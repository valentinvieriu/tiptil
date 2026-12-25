import { afterEach, beforeEach, test, vi } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { useNameChecks } from '~/composables/useNameChecks'
import { resetRdapBootstrapCacheForTests } from '~/composables/domain/rdap'
import { CheckStage, DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'

const { AVAILABLE, REGISTERED, RESERVED, INDETERMINATE, ERROR } = DomainAvailabilityStatus

interface CheckRequest {
  domains: string[]
  concurrencyLimit: number
}

// What DNS says about each name, and what the registry answers for it.
let dns: Record<string, DomainAvailabilityStatus>
let registry: (domain: string) => Response | Error | Promise<Response>
let workerRequests: CheckRequest[]
let registryRequests: string[]

// Stands in for domainCheck.worker.ts and speaks its message protocol.
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null

  postMessage(request: CheckRequest) {
    workerRequests.push(request)
    queueMicrotask(() => {
      const { domains } = request
      for (const domain of domains) {
        const status = dns[domain] ?? INDETERMINATE
        const result: DomainResult = {
          domain,
          status,
          error: false,
          link: `https://domainr.com/${domain}`,
          confidenceReasons: ['From DNS.'],
          isParkedByNs: false,
          ...(status === INDETERMINATE ? { unsureReason: 'cannot-tell' as const } : {}),
        }
        this.onmessage?.({ data: { type: 'single_result', result } })
      }
      this.onmessage?.({
        data: { type: 'progress', progressState: { stage: CheckStage.COMPLETE, domainsProcessed: domains.length } },
      })
    })
  }

  terminate() {}
}

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  dns = {}
  registry = () => answer(404)
  workerRequests = []
  registryRequests = []
  resetRdapBootstrapCacheForTests()

  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === 'https://data.iana.org/rdap/dns.json') {
      return answer(200, { services: [[['test', 'example', 'invalid'], ['https://rdap.example/']]] })
    }

    const domain = url.split('/').at(-1)!
    registryRequests.push(domain)
    const response = await registry(domain)
    if (response instanceof Error) throw response
    return response
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  resetRdapBootstrapCacheForTests()
})

// One name with some endings, and what the page then knows about it.
const setUp = () => {
  const { answers, checkDomains, verify, isWaiting, getTone } = useNameChecks()
  const statusOf = (domain: string) => answers.get(domain)?.status
  return { answers, statusOf, verify, isWaiting, getTone, checkDomains }
}

test('a check asks the worker for 25 names at a time and never asks a registry', async () => {
  dns = { 'lumen.test': AVAILABLE, 'lumen.example': REGISTERED }
  const { checkDomains, getTone } = setUp()
  await checkDomains(['lumen.example', 'lumen.invalid', 'lumen.test'])

  assert.deepEqual(workerRequests, [
    { domains: ['lumen.example', 'lumen.invalid', 'lumen.test'], concurrencyLimit: 25 },
  ])
  assert.equal(getTone('lumen.test'), 'free')
  assert.equal(getTone('lumen.example'), 'taken')
  assert.equal(getTone('lumen.invalid'), 'unclear')
  assert.equal(getTone('lumen.other'), 'skipped')
  assert.deepEqual(registryRequests, [])
})

test('only the domains without an answer are asked about, and nobody asks twice at once', async () => {
  dns = { 'lumen.test': AVAILABLE }
  const { checkDomains, isWaiting, getTone, statusOf } = setUp()
  const first = checkDomains(['lumen.test'])
  assert.equal(isWaiting('lumen.test'), true)
  assert.equal(getTone('lumen.test'), 'pending')

  const second = checkDomains(['lumen.test', 'lumen.example'])
  await second
  assert.equal(statusOf('lumen.test'), AVAILABLE, 'it waited for the first check too')
  await first
  await checkDomains(['lumen.test', 'lumen.example'])
  assert.deepEqual(
    workerRequests.map(request => request.domains),
    [['lumen.test'], ['lumen.example']],
  )
})

test('a check that repeats asks again about unsure names only', async () => {
  dns = { 'lumen.test': AVAILABLE }
  const { checkDomains } = setUp()
  await checkDomains(['lumen.test', 'lumen.example'])
  await checkDomains(['lumen.test', 'lumen.example'], { again: true })
  assert.deepEqual(workerRequests.at(-1)?.domains, ['lumen.example'])
})

test('after a stop, nothing waits and the same names can be checked at once', async () => {
  dns = { 'lumen.test': AVAILABLE }
  const { checkDomains, getTone } = setUp()
  const stopper = new AbortController()
  const stopped = checkDomains(['lumen.test'], { signal: stopper.signal })
  stopper.abort()
  assert.equal(getTone('lumen.test'), 'skipped')

  await checkDomains(['lumen.test'])
  assert.equal(getTone('lumen.test'), 'free')
  await stopped
})

test('a reserved name counts as not available, and stays so in a repeated search', async () => {
  dns = { 'lumen.test': AVAILABLE }
  registry = () => answer(404, { description: ['lumen.test is a reserved name'] })
  const { checkDomains, verify, statusOf } = setUp()
  await checkDomains(['lumen.test'])

  const verified = await verify('lumen.test')
  assert.equal(verified?.status, RESERVED)
  assert.equal(verified?.rdapVerification?.reservedNote, 'lumen.test is a reserved name')
  assert.equal(statusOf('lumen.test'), RESERVED)

  await checkDomains(['lumen.test'], { again: true })
  assert.equal(workerRequests.length, 1)
  assert.equal(statusOf('lumen.test'), RESERVED)
})

test('an unsure name can be asked about, and a 404 frees it', async () => {
  const { checkDomains, verify, statusOf } = setUp()
  await checkDomains(['lumen.test'])
  assert.equal(statusOf('lumen.test'), INDETERMINATE)

  await verify('lumen.test')
  assert.equal(statusOf('lumen.test'), AVAILABLE)
})

test('a failed lookup leaves the row as it is, and a retry asks again', async () => {
  dns = { 'lumen.test': AVAILABLE }
  registry = () => new TypeError('Failed to fetch')
  const { checkDomains, verify, answers, statusOf } = setUp()
  await checkDomains(['lumen.test'])

  await verify('lumen.test')
  assert.equal(statusOf('lumen.test'), AVAILABLE)
  assert.equal(answers.get('lumen.test')?.rdapVerification?.status, 'error')

  registry = () => answer(200, { objectClassName: 'domain', ldhName: 'lumen.test', status: ['client hold'] })
  await verify('lumen.test')
  assert.equal(registryRequests.length, 2)
  assert.equal(statusOf('lumen.test'), REGISTERED)
  assert.equal(answers.get('lumen.test')?.rdapVerification?.phase, 'on-hold')

  // The registry has answered, so there is nothing left to ask.
  await verify('lumen.test')
  assert.equal(registryRequests.length, 2)
})

test('a failed lookup does not make an old DNS answer look fresh', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  dns = { 'lumen.test': AVAILABLE }
  registry = () => answer(429)
  const { checkDomains, verify } = setUp()
  await checkDomains(['lumen.test'])

  vi.setSystemTime(Date.now() + 4 * 60_000)
  await verify('lumen.test')
  await checkDomains(['lumen.test'], { again: true })
  assert.equal(workerRequests.length, 1, 'still cached after 4 minutes')

  vi.setSystemTime(Date.now() + 2 * 60_000)
  await checkDomains(['lumen.test'], { again: true })
  assert.equal(workerRequests.length, 2, 'asked again after 6 minutes')
})

test('names that DNS settled or could not check are never sent to a registry', async () => {
  dns = { 'lumen.test': REGISTERED, 'lumen.example': ERROR }
  const { checkDomains, verify } = setUp()
  await checkDomains(['lumen.test', 'lumen.example'])

  assert.equal((await verify('lumen.test'))?.status, REGISTERED)
  assert.equal((await verify('lumen.example'))?.status, ERROR)
  assert.equal(await verify('other.test'), null)
  assert.deepEqual(registryRequests, [])
})

test('a late registry answer does not overrule a newer DNS result', async () => {
  const { checkDomains, verify, statusOf } = setUp()
  let answerLate = () => {}
  registry = () => new Promise<Response>(resolve => (answerLate = () => resolve(answer(404))))
  await checkDomains(['lumen.test'])

  const lookup = verify('lumen.test')
  await vi.waitFor(() => assert.equal(registryRequests.length, 1))

  dns = { 'lumen.test': REGISTERED }
  await checkDomains(['lumen.test'], { again: true })
  answerLate()

  assert.equal((await lookup)?.status, REGISTERED)
  assert.equal(statusOf('lumen.test'), REGISTERED)
})

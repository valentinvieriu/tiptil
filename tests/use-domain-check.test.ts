import { afterEach, beforeEach, test, vi } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { useDomainCheck } from '~/composables/useDomainCheck'
import { resetRdapBootstrapCacheForTests } from '~/composables/domain/rdap'
import { CheckStage, DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'

const { AVAILABLE, REGISTERED, RESERVED, INDETERMINATE, ERROR } = DomainAvailabilityStatus

interface CheckRequest {
  domainName: string
  tlds: string[]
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
      const domains = request.tlds.map(tld => `${request.domainName}${tld}`)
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

const domainsOf = (results: DomainResult[]) => results.map(result => result.domain)

test('a check asks the worker for 25 names at a time and never asks a registry', async () => {
  dns = { 'lumen.test': AVAILABLE, 'lumen.example': REGISTERED }
  const { checkDomains, groupedResults } = useDomainCheck()
  await checkDomains('lumen', ['.test', '.example', '.invalid'])

  assert.deepEqual(workerRequests, [
    { domainName: 'lumen', tlds: ['.example', '.invalid', '.test'], concurrencyLimit: 25 },
  ])
  assert.deepEqual(domainsOf(groupedResults.value.available), ['lumen.test'])
  assert.deepEqual(domainsOf(groupedResults.value.notAvailable), ['lumen.example'])
  assert.deepEqual(domainsOf(groupedResults.value.other), ['lumen.invalid'])
  assert.deepEqual(groupedResults.value.premium, [])
  assert.deepEqual(registryRequests, [])
})

test('a reserved name is grouped as not available, and stays so in a repeated search', async () => {
  dns = { 'lumen.test': AVAILABLE }
  registry = () => answer(404, { description: ['lumen.test is a reserved name'] })
  const { checkDomains, verifyDomainWithRdap, groupedResults } = useDomainCheck()
  await checkDomains('lumen', ['.test'])

  const verified = await verifyDomainWithRdap('lumen.test')
  assert.equal(verified?.status, RESERVED)
  assert.equal(verified?.rdapVerification?.reservedNote, 'lumen.test is a reserved name')
  assert.deepEqual(domainsOf(groupedResults.value.notAvailable), ['lumen.test'])
  assert.deepEqual(groupedResults.value.available, [])

  await checkDomains('lumen', ['.test'])
  assert.equal(workerRequests.length, 1)
  assert.deepEqual(domainsOf(groupedResults.value.notAvailable), ['lumen.test'])
})

test('an unsure name can be asked about, and a 404 frees it', async () => {
  const { checkDomains, verifyDomainWithRdap, groupedResults } = useDomainCheck()
  await checkDomains('lumen', ['.test'])
  assert.deepEqual(domainsOf(groupedResults.value.other), ['lumen.test'])

  await verifyDomainWithRdap('lumen.test')
  assert.deepEqual(domainsOf(groupedResults.value.available), ['lumen.test'])
  assert.deepEqual(groupedResults.value.other, [])
})

test('a failed lookup leaves the row in its group, and a retry asks again', async () => {
  dns = { 'lumen.test': AVAILABLE }
  registry = () => new TypeError('Failed to fetch')
  const { checkDomains, verifyDomainWithRdap, groupedResults } = useDomainCheck()
  await checkDomains('lumen', ['.test'])

  await verifyDomainWithRdap('lumen.test')
  assert.deepEqual(domainsOf(groupedResults.value.available), ['lumen.test'])
  assert.equal(groupedResults.value.available[0]?.rdapVerification?.status, 'error')

  registry = () => answer(200, { objectClassName: 'domain', ldhName: 'lumen.test', status: ['client hold'] })
  await verifyDomainWithRdap('lumen.test')
  assert.equal(registryRequests.length, 2)
  assert.equal(groupedResults.value.notAvailable[0]?.rdapVerification?.phase, 'on-hold')

  // The registry has answered, so there is nothing left to ask.
  await verifyDomainWithRdap('lumen.test')
  assert.equal(registryRequests.length, 2)
})

test('a failed lookup does not make an old DNS answer look fresh', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  dns = { 'lumen.test': AVAILABLE }
  registry = () => answer(429)
  const { checkDomains, verifyDomainWithRdap } = useDomainCheck()
  await checkDomains('lumen', ['.test'])

  vi.setSystemTime(Date.now() + 4 * 60_000)
  await verifyDomainWithRdap('lumen.test')
  await checkDomains('lumen', ['.test'])
  assert.equal(workerRequests.length, 1, 'still cached after 4 minutes')

  vi.setSystemTime(Date.now() + 2 * 60_000)
  await checkDomains('lumen', ['.test'])
  assert.equal(workerRequests.length, 2, 'asked again after 6 minutes')
})

test('names that DNS settled or could not check are never sent to a registry', async () => {
  dns = { 'lumen.test': REGISTERED, 'lumen.example': ERROR }
  const { checkDomains, verifyDomainWithRdap } = useDomainCheck()
  await checkDomains('lumen', ['.test', '.example'])

  assert.equal((await verifyDomainWithRdap('lumen.test'))?.status, REGISTERED)
  assert.equal((await verifyDomainWithRdap('lumen.example'))?.status, ERROR)
  assert.equal(await verifyDomainWithRdap('other.test'), null)
  assert.deepEqual(registryRequests, [])
})

test('a late registry answer does not overrule a newer DNS result', async () => {
  const { checkDomains, verifyDomainWithRdap, groupedResults } = useDomainCheck()
  let answerLate = () => {}
  registry = () => new Promise<Response>(resolve => (answerLate = () => resolve(answer(404))))
  await checkDomains('lumen', ['.test'])

  const lookup = verifyDomainWithRdap('lumen.test')
  await vi.waitFor(() => assert.equal(registryRequests.length, 1))

  dns = { 'lumen.test': REGISTERED }
  await checkDomains('lumen', ['.test'])
  answerLate()

  assert.equal((await lookup)?.status, REGISTERED)
  assert.deepEqual(domainsOf(groupedResults.value.notAvailable), ['lumen.test'])
})

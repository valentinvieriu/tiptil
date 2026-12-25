import { afterEach, test, vi } from 'vite-plus/test'
import assert from 'node:assert/strict'

import checkDomainAvailability, { type WildcardTests } from '~/composables/domain/checker'
import { handleError } from '~/composables/domain/dns'
import { resolveTld } from '~/composables/domain/tld'
import {
  DNS_RECORD_TYPE_A,
  DNS_RECORD_TYPE_CNAME,
  DNS_RECORD_TYPE_DS,
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
  DNS_STATUS_REFUSED,
  DNS_STATUS_SERVFAIL,
} from '~/composables/domain/constants'
import {
  CheckStage,
  DomainAvailabilityStatus,
  ErrorCategory,
  type DomainResult,
  type ProgressState,
} from '~/composables/domain/types'
import { ACTIVE_DOH_PROVIDERS, PROVIDERS } from '~/config/appConfig'
import type { DnsResponse } from '~/utils/DohResolver'

const { AVAILABLE, REGISTERED, INDETERMINATE } = DomainAvailabilityStatus

const TYPES: Record<number, string> = {
  [DNS_RECORD_TYPE_A]: 'A',
  [DNS_RECORD_TYPE_NS]: 'NS',
  [DNS_RECORD_TYPE_DS]: 'DS',
  [DNS_RECORD_TYPE_TXT]: 'TXT',
}

const baseResponse = (status: number, overrides: Partial<DnsResponse> = {}): DnsResponse => ({
  Status: status,
  TC: false,
  RD: true,
  RA: true,
  AD: false,
  CD: false,
  Question: [],
  ...overrides,
})

const answer = (name: string, type: number, ...data: string[]): DnsResponse =>
  baseResponse(DNS_STATUS_NOERROR, { Answer: data.map(value => ({ name: `${name}.`, type, TTL: 300, data: value })) })

const nodata = (zone: string): DnsResponse =>
  baseResponse(DNS_STATUS_NOERROR, {
    Authority: [{ name: `${zone}.`, type: DNS_RECORD_TYPE_SOA, TTL: 300, data: `ns.${zone}. a.${zone}. 1 2 3 4 5` }],
  })

const nsRecords = (name: string, ...hosts: string[]) =>
  answer(name, DNS_RECORD_TYPE_NS, ...(hosts.length ? hosts : ['ns1.example.net.']))
const dsRecord = (name: string) => answer(name, DNS_RECORD_TYPE_DS, '12345 13 2 abcdef')
const NX = baseResponse(DNS_STATUS_NXDOMAIN)
const SERVFAIL = baseResponse(DNS_STATUS_SERVFAIL)
const REFUSED = baseResponse(DNS_STATUS_REFUSED)
const TIMEOUT = new Error('DoH request to https://dns.example/dns-query timed out after 2500ms')

interface MockRequest {
  provider: string
  // 'CF' or 'GG', then the record type: 'CF NS'.
  key: string
  name: string
  url: URL
  init?: RequestInit
}
type MockReply = DnsResponse | Error | undefined
type MockHandler = (request: MockRequest) => MockReply | Promise<MockReply>

const SHORT_NAMES: Record<string, string> = {
  [PROVIDERS.cloudflare.baseUrl]: 'CF',
  [PROVIDERS.google.baseUrl]: 'GG',
}

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Replaces fetch and returns the list of requests, which grows as they come in. */
const mockDns = (handler: MockHandler): MockRequest[] => {
  const requests: MockRequest[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const provider = SHORT_NAMES[`${url.origin}${url.pathname}`] ?? url.hostname
    const type = TYPES[Number(url.searchParams.get('type'))] ?? url.searchParams.get('type')
    const request = { provider, key: `${provider} ${type}`, name: url.searchParams.get('name') ?? '', url, init }
    requests.push(request)

    const reply = (await handler(request)) ?? NX
    if (reply instanceof Error) throw reply
    return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/dns-json' } })
  }) as typeof fetch
  return requests
}

interface NameWorld {
  // Answers about the name, by resolver and record type: { 'CF NS': NX }.
  name?: Record<string, MockReply>
  // Answers about any random name under the ending. Default: no such name.
  random?: Record<string, MockReply>
}

/** Checks one name against fixed answers and returns the queries as short lines. */
const check = async (
  domain: string,
  world: NameWorld,
  providers: Parameters<typeof checkDomainAvailability>[1] = ACTIVE_DOH_PROVIDERS,
) => {
  const requests = mockDns(({ key, name }) => {
    if (name === `_for-sale.${domain}`) return world.name?.[key]
    return name === domain ? world.name?.[key] : world.random?.[key]
  })
  const result = await checkDomainAvailability(domain, providers)
  const asked = requests.map(({ key, name }) =>
    name === domain || name.startsWith('_for-sale.') ? key : `${key} random`,
  )
  return { result, asked, requests }
}

const outcomes = (result: DomainResult) =>
  (result.evidence ?? []).map(entry => `${entry.provider} ${entry.recordType} ${entry.outcome}`)

test('a delegated name is registered after one query, and Google is never asked', async () => {
  const domain = 'name.test'
  const { result, asked } = await check(domain, { name: { 'CF NS': nsRecords(domain) } })

  assert.equal(result.status, REGISTERED)
  assert.equal(result.error, false)
  assert.deepEqual(asked, ['CF NS', 'CF TXT'])
  assert.deepEqual(outcomes(result), ['Cloudflare NS delegated'])
  assert.deepEqual(result.providerStatuses, [{ name: 'Cloudflare', ok: true }])
  assert.equal(result.unsureReason, undefined)
  assert.equal(result.forSale, undefined)
  assert.equal(result.wildcardDetected, undefined)
})

test('a free name takes two queries: NS on the first resolver, DS on the second', async () => {
  const { result, asked } = await check('name.test', {})

  assert.equal(result.status, AVAILABLE)
  assert.deepEqual(asked, ['CF NS', 'GG DS'])
  assert.deepEqual(outcomes(result), ['Cloudflare NS no-such-name', 'Google DS no-such-name'])
  assert.deepEqual(result.providerStatuses, [
    { name: 'Cloudflare', ok: true },
    { name: 'Google', ok: true },
  ])
  assert.equal(result.unsureReason, undefined)
  assert.ok(result.confidenceReasons.includes('Provider Cloudflare (NS): Non-Existent Domain'))
  assert.ok(result.confidenceReasons.includes('Provider Google (DS): Non-Existent Domain'))
})

test('a stale "no such name" loses against the registry, with either resolver first', async () => {
  const domain = 'name.test'
  const reversed = ACTIVE_DOH_PROVIDERS.toReversed()

  for (const reply of [dsRecord(domain), nodata('test')]) {
    const cloudflareStale = await check(domain, { name: { 'CF NS': NX, 'GG DS': reply } })
    assert.equal(cloudflareStale.result.status, REGISTERED)
    assert.deepEqual(outcomes(cloudflareStale.result), ['Cloudflare NS no-such-name', 'Google DS exists'])

    const googleStale = await check(domain, { name: { 'GG NS': NX, 'CF DS': reply } }, reversed)
    assert.equal(googleStale.result.status, REGISTERED)
    assert.deepEqual(outcomes(googleStale.result), ['Google NS no-such-name', 'Cloudflare DS exists'])
  }

  // The old engine gave "registered" or "unsure" here depending on a hash.
  const oneSided = { 'CF NS': nsRecords(domain), 'CF DS': nodata('test'), 'GG NS': NX, 'GG DS': NX }
  assert.equal((await check(domain, { name: oneSided })).result.status, REGISTERED)
  assert.equal((await check(domain, { name: oneSided }, reversed)).result.status, REGISTERED)
})

test('broken nameservers cannot hide a registered name', async () => {
  const domain = 'name.test'
  for (const broken of [SERVFAIL, REFUSED, baseResponse(DNS_STATUS_NOERROR), nodata(domain)]) {
    const { result, asked } = await check(domain, { name: { 'CF NS': broken, 'GG DS': nodata('test') } })
    assert.equal(result.status, REGISTERED)
    assert.equal(result.wildcardDetected, false)
    // The for-sale record sits on the same nameservers, so ask only if they answer.
    const sale = broken.Status === DNS_STATUS_NOERROR ? ['CF TXT'] : []
    assert.deepEqual(asked, ['CF NS', 'GG DS', 'GG NS random', ...sale])
  }

  // Silent nameservers make both resolvers time out. The registry still answers.
  const silent = await check(domain, { name: { 'CF NS': TIMEOUT, 'GG NS': TIMEOUT, 'CF DS': nodata('test') } })
  assert.equal(silent.result.status, REGISTERED)
  assert.deepEqual(silent.asked, ['CF NS', 'CF NS', 'GG NS', 'CF DS', 'CF NS random'])

  // A DS record needs no wildcard test: no registry signs a name nobody has.
  const signed = await check(domain, { name: { 'CF NS': SERVFAIL, 'GG DS': dsRecord(domain) } })
  assert.equal(signed.result.status, REGISTERED)
  assert.deepEqual(signed.asked, ['CF NS', 'GG DS'])
})

test('an unclear answer leads to the question the resolver has not had yet', async () => {
  // .tm often sends signatures that do not validate, for names nobody has.
  const free = await check('name.tm', { name: { 'GG DS': SERVFAIL } })
  assert.equal(free.result.status, AVAILABLE)
  assert.deepEqual(free.asked, ['CF NS', 'GG DS', 'GG NS'])

  const worse = await check('name.tm', { name: { 'CF NS': SERVFAIL, 'GG DS': SERVFAIL } })
  assert.equal(worse.result.status, AVAILABLE)
  assert.deepEqual(worse.asked, ['CF NS', 'GG DS', 'CF DS', 'GG NS'])

  const taken = await check('name.tm', { name: { 'GG DS': SERVFAIL, 'GG NS': nsRecords('name.tm') } })
  assert.equal(taken.result.status, REGISTERED)

  const nothing = { 'CF NS': SERVFAIL, 'CF DS': SERVFAIL, 'GG NS': SERVFAIL, 'GG DS': SERVFAIL }
  const unsure = await check('name.tm', { name: nothing })
  assert.equal(unsure.result.status, INDETERMINATE)
  assert.equal(unsure.result.unsureReason, 'cannot-tell')
  assert.equal(unsure.asked.length, 4)
})

test('after a server failure, available needs "no such name" from both resolvers', async () => {
  const domain = 'name.test'
  const both = await check(domain, { name: { 'CF NS': SERVFAIL } })
  assert.equal(both.result.status, AVAILABLE)
  assert.deepEqual(both.asked, ['CF NS', 'GG DS', 'CF DS'])

  const one = await check(domain, { name: { 'CF NS': SERVFAIL, 'CF DS': SERVFAIL } })
  assert.equal(one.result.status, INDETERMINATE)
  assert.equal(one.result.unsureReason, 'cannot-tell')

  const contradicted = await check(domain, { name: { 'CF NS': SERVFAIL, 'CF DS': nodata('test') } })
  assert.equal(contradicted.result.status, REGISTERED)
})

test('a name held in the registry zone without nameservers is registered', async () => {
  const { result, asked } = await check('name.de', { name: { 'CF NS': nodata('de') } })

  assert.equal(result.status, REGISTERED)
  assert.equal(result.wildcardDetected, false)
  // No nameservers, so nowhere to publish a for-sale record.
  assert.deepEqual(asked, ['CF NS', 'CF NS random'])
  assert.deepEqual(outcomes(result), ['Cloudflare NS not-delegated'])
})

const PH_ADDRESS = answer('any.ph', DNS_RECORD_TYPE_A, '192.0.2.42')
const phWorld = (name: Record<string, MockReply> = {}): NameWorld => ({
  name: {
    'CF NS': nodata('ph'),
    'CF DS': nodata('ph'),
    'CF A': SERVFAIL,
    'GG NS': nodata('ph'),
    'GG DS': nodata('ph'),
    'GG A': PH_ADDRESS,
    ...name,
  },
  random: { 'CF NS': nodata('ph'), 'CF A': SERVFAIL, 'GG NS': nodata('ph'), 'GG A': PH_ADDRESS },
})

test('on a wildcard ending, a name that behaves like a random name is available', async () => {
  const { result, asked } = await check('name.ph', phWorld())

  assert.equal(result.status, AVAILABLE)
  assert.equal(result.wildcardDetected, true)
  assert.deepEqual(asked.slice(0, 3), ['CF NS', 'CF NS random', 'GG NS'])
  assert.deepEqual(asked.slice(3).sort(), ['CF A', 'GG A', 'GG A random'])
  assert.deepEqual(outcomes(result), ['Cloudflare NS not-delegated', 'Google NS not-delegated'])
})

test('on a wildcard ending, any difference from a random name blocks "available"', async () => {
  const cases: Array<[Record<string, MockReply>, DomainAvailabilityStatus, string | undefined]> = [
    [{ 'GG A': answer('name.ph', DNS_RECORD_TYPE_A, '198.51.100.7') }, INDETERMINATE, 'cannot-tell'],
    [{ 'GG A': nodata('ph') }, INDETERMINATE, 'cannot-tell'],
    // One resolver can still have the address from before the registration.
    [{ 'CF A': nodata('ph') }, INDETERMINATE, 'cannot-tell'],
    [{ 'CF A': answer('name.ph', DNS_RECORD_TYPE_A, '198.51.100.7') }, INDETERMINATE, 'cannot-tell'],
    [{ 'GG A': TIMEOUT }, INDETERMINATE, 'no-answer'],
    [{ 'GG NS': NX }, INDETERMINATE, 'cannot-tell'],
    [{ 'GG NS': SERVFAIL }, INDETERMINATE, 'cannot-tell'],
    [{ 'GG NS': TIMEOUT }, INDETERMINATE, 'no-answer'],
    [{ 'GG NS': nsRecords('name.ph') }, REGISTERED, undefined],
    [{ 'CF NS': nsRecords('name.ph') }, REGISTERED, undefined],
  ]
  for (const [name, status, unsureReason] of cases) {
    const { result } = await check('name.ph', phWorld(name))
    assert.equal(result.status, status, JSON.stringify(name))
    assert.equal(result.unsureReason, unsureReason, JSON.stringify(name))
  }
})

test('on a wildcard ending, an empty DS answer is no proof of existence', async () => {
  for (const reply of [NX, SERVFAIL, REFUSED]) {
    const unsure = await check('name.ph', phWorld({ 'CF NS': reply }))
    assert.equal(unsure.result.status, INDETERMINATE)
    assert.equal(unsure.result.unsureReason, 'cannot-tell')
    assert.equal(unsure.result.wildcardDetected, true)
    assert.ok(outcomes(unsure.result).includes('Google DS not-delegated'))

    // The second resolver still gets the chance to show a delegation.
    const taken = await check('name.ph', phWorld({ 'CF NS': reply, 'GG NS': nsRecords('name.ph') }))
    assert.equal(taken.result.status, REGISTERED)
  }
})

test('the address test works with one resolver that refuses addresses', async () => {
  // Google first: the test then starts at Cloudflare, which refuses these addresses.
  const reversed = await check('name.ph', phWorld(), ACTIVE_DOH_PROVIDERS.toReversed())
  assert.equal(reversed.result.status, AVAILABLE)
  assert.deepEqual(reversed.asked.slice(-4).sort(), ['CF A', 'CF A random', 'GG A', 'GG A random'])

  const mixed = await check('name.ph', phWorld({ 'GG A': SERVFAIL, 'CF A': PH_ADDRESS }))
  assert.equal(mixed.result.status, AVAILABLE)
  assert.deepEqual(mixed.asked.slice(-3).sort(), ['CF A', 'GG A', 'GG A random'])
})

test('a wildcard CNAME or a failed wildcard test never settles a name', async () => {
  const cname = answer('any.test', DNS_RECORD_TYPE_CNAME, 'parking.example.')
  const viaCname = await check('name.test', {
    name: { 'CF NS': cname, 'CF DS': cname, 'GG NS': cname, 'GG DS': cname },
    random: { 'CF NS': cname, 'GG NS': cname },
  })
  assert.equal(viaCname.result.status, INDETERMINATE)
  assert.equal(viaCname.result.unsureReason, 'cannot-tell')

  const failed = await check('name.test', { name: { 'CF NS': nodata('test') }, random: { 'CF NS': TIMEOUT } })
  assert.equal(failed.result.status, INDETERMINATE)
  assert.equal(failed.result.unsureReason, 'no-answer')
  assert.equal(failed.result.wildcardDetected, undefined)

  const broken = await check('name.test', { name: { 'CF NS': nodata('test') }, random: { 'CF NS': SERVFAIL } })
  assert.equal(broken.result.status, INDETERMINATE)
  assert.equal(broken.result.unsureReason, 'cannot-tell')
})

test('each ending is tested once per run, and a failed test is tried again', async () => {
  let randomReply: MockReply = SERVFAIL
  const requests = mockDns(({ name }) => (/^x.{12,}\.de$/.test(name) ? randomReply : nodata('de')))
  const randomQueries = () => new Set(requests.filter(({ name }) => /^x.{12,}\.de$/.test(name)).map(({ name }) => name))
  const tests: WildcardTests = new Map()
  const run = (domain: string) =>
    checkDomainAvailability(domain, ACTIVE_DOH_PROVIDERS, undefined, undefined, tests).then(result => result.status)

  assert.equal(await run('first.de'), INDETERMINATE)
  assert.equal(randomQueries().size, 1)

  randomReply = NX
  assert.deepEqual(await Promise.all([run('second.de'), run('third.de')]), [REGISTERED, REGISTERED])
  assert.equal(await run('fourth.de'), REGISTERED)
  assert.equal(randomQueries().size, 2)
})

test('when the first resolver fails, the second one can prove "registered" alone', async () => {
  const domain = 'name.test'
  const { result, asked } = await check(domain, {
    name: { 'CF NS': TIMEOUT, 'CF DS': TIMEOUT, 'GG NS': nsRecords(domain) },
  })

  assert.equal(result.status, REGISTERED)
  assert.deepEqual(asked, ['CF NS', 'CF NS', 'GG NS', 'GG TXT'])
  assert.deepEqual(outcomes(result), ['Cloudflare NS no-answer', 'Google NS delegated'])
  assert.deepEqual(result.providerStatuses, [
    { name: 'Cloudflare', ok: false, errorMessage: 'DNS request timed out' },
    { name: 'Google', ok: true },
  ])
})

test('one resolver alone never makes a name available', async () => {
  const cloudflareDown = await check('name.test', { name: { 'CF NS': TIMEOUT, 'CF DS': TIMEOUT } })
  assert.equal(cloudflareDown.result.status, INDETERMINATE)
  assert.equal(cloudflareDown.result.unsureReason, 'no-answer')
  // The failed resolver gets one more try, without a second round of retries.
  assert.deepEqual(cloudflareDown.asked, ['CF NS', 'CF NS', 'GG NS', 'CF DS'])

  const googleDown = await check('name.test', { name: { 'GG DS': new TypeError('Failed to fetch') } })
  assert.equal(googleDown.result.status, INDETERMINATE)
  assert.equal(googleDown.result.unsureReason, 'no-answer')
  // A resolver that cannot even answer DS is not asked for more.
  assert.deepEqual(googleDown.asked, ['CF NS', 'GG DS', 'GG DS'])
  assert.equal(googleDown.result.providerStatuses?.[1]?.errorMessage, 'Network connection issue')

  const onlyOne = await check('name.test', {}, ACTIVE_DOH_PROVIDERS.slice(0, 1))
  assert.equal(onlyOne.result.status, INDETERMINATE)

  const recovered = await check('name.test', { name: { 'CF NS': TIMEOUT } })
  assert.equal(recovered.result.status, AVAILABLE)
  assert.deepEqual(outcomes(recovered.result), [
    'Cloudflare NS no-answer',
    'Google NS no-such-name',
    'Cloudflare DS no-such-name',
  ])
})

test('no resolver answers: unsure, with every failure in the evidence', async () => {
  const offline = new TypeError('Load failed')
  const { result } = await check('name.test', {
    name: { 'CF NS': TIMEOUT, 'CF DS': TIMEOUT, 'GG NS': offline, 'GG DS': offline },
  })

  assert.equal(result.status, INDETERMINATE)
  assert.equal(result.error, false)
  assert.equal(result.unsureReason, 'no-answer')
  assert.deepEqual(result.evidence, [
    { provider: 'Cloudflare', recordType: 'NS', outcome: 'no-answer', detail: 'DNS request timed out' },
    { provider: 'Google', recordType: 'NS', outcome: 'no-answer', detail: 'Network connection issue' },
    { provider: 'Cloudflare', recordType: 'DS', outcome: 'no-answer', detail: 'DNS request timed out' },
    { provider: 'Google', recordType: 'DS', outcome: 'no-answer', detail: 'Network connection issue' },
  ])
})

test('HTTP errors and answers that are not DNS are failures, never evidence', async () => {
  const bodies = [
    () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
    () => new Response('null', { headers: { 'content-type': 'application/json' } }),
    () => new Response('not json', { headers: { 'content-type': 'application/dns-json' } }),
    () => new Response('<html>sign in</html>', { headers: { 'content-type': 'text/html' } }),
    () => new Response('{"Status":3}', { status: 403, headers: { 'content-type': 'application/dns-json' } }),
  ]
  for (const body of bodies) {
    globalThis.fetch = (async () => body()) as typeof fetch
    const result = await checkDomainAvailability('name.test', ACTIVE_DOH_PROVIDERS)
    assert.equal(result.status, INDETERMINATE)
    assert.equal(result.unsureReason, 'no-answer')
  }
})

test('second-level names the registry does not sell stop after one "no such name"', async () => {
  const { result, asked } = await check('name.br', {})
  assert.equal(result.status, INDETERMINATE)
  assert.equal(result.unsureReason, 'cannot-tell')
  assert.deepEqual(asked, ['CF NS'])
  assert.ok(result.confidenceReasons.some(reason => reason.includes('only sells third-level names such as com.br')))

  const taken = await check('name.br', { name: { 'CF NS': nsRecords('name.br') } })
  assert.equal(taken.result.status, REGISTERED)
})

test('parking is read from the nameservers already in hand', async () => {
  const domain = 'name.test'
  const parked = await check(domain, { name: { 'CF NS': nsRecords(domain, 'ns1.sedoparking.com.') } })
  assert.equal(parked.result.isParkedByNs, true)
  const normal = await check(domain, { name: { 'CF NS': nsRecords(domain, 'ns1.example.net.') } })
  assert.equal(normal.result.isParkedByNs, false)
})

test('dnssecValidated follows the AD flag of the deciding answers', async () => {
  const signedNx = { ...NX, AD: true }
  const both = await check('name.test', { name: { 'CF NS': signedNx, 'GG DS': signedNx } })
  assert.equal(both.result.dnssecValidated, true)
  const one = await check('name.test', { name: { 'CF NS': signedNx, 'GG DS': NX } })
  assert.equal(one.result.dnssecValidated, false)
})

test('the for-sale record of a registered name is read, and only there', async () => {
  const domain = 'name.test'
  const sale = answer(`_for-sale.${domain}`, DNS_RECORD_TYPE_TXT, '"v=FORSALE1;fval=EUR999"')
  const taken = await check(domain, { name: { 'CF NS': nsRecords(domain), 'CF TXT': sale } })
  assert.deepEqual(taken.result.forSale, { price: 'EUR 999' })
  assert.equal(taken.requests.at(-1)?.name, '_for-sale.name.test')

  const free = await check(domain, { name: { 'CF TXT': sale } })
  assert.equal(free.result.status, AVAILABLE)
  assert.equal(free.result.forSale, undefined)
  assert.ok(!free.asked.includes('CF TXT'))
})

test('a failed for-sale query changes nothing and is not repeated', async () => {
  const domain = 'name.test'
  for (const reply of [TIMEOUT, SERVFAIL, new TypeError('Failed to fetch')]) {
    const { result, asked } = await check(domain, { name: { 'CF NS': nsRecords(domain), 'CF TXT': reply } })
    assert.equal(result.status, REGISTERED)
    assert.equal(result.forSale, undefined)
    assert.deepEqual(result.providerStatuses, [{ name: 'Cloudflare', ok: true }])
    assert.deepEqual(asked, ['CF NS', 'CF TXT'])
  }
})

/** A fetch that never answers, but stops when its signal does, like the real one. */
const hang = (init?: RequestInit) =>
  new Promise<Error>(resolve =>
    init?.signal?.addEventListener('abort', () =>
      resolve(new DOMException('The operation was aborted.', 'AbortError')),
    ),
  )

test('a silent resolver is given up after its timeout, and the for-sale query after a shorter one', async () => {
  vi.useFakeTimers()
  const domain = 'name.test'
  const requests = mockDns(({ key, init }) => {
    if (key === 'GG NS') return nsRecords(domain)
    return hang(init)
  })
  let isDone = false
  const check = checkDomainAvailability(domain, ACTIVE_DOH_PROVIDERS).finally(() => (isDone = true))

  // Two attempts of 2.5 s and a short pause, then Google, then 1.5 s for the notice.
  await vi.advanceTimersByTimeAsync(5000)
  assert.deepEqual(
    requests.map(request => request.key),
    ['CF NS', 'CF NS'],
  )
  await vi.advanceTimersByTimeAsync(500)
  assert.equal(requests.at(-1)?.key, 'GG TXT')
  assert.equal(isDone, false)
  await vi.advanceTimersByTimeAsync(1500)
  assert.equal(isDone, true)
  const result = await check
  assert.equal(result.status, REGISTERED)
  assert.equal(result.evidence?.[0]?.detail, 'DNS request timed out')
})

test('aborting rejects, reports the cancellation and sends nothing more', async () => {
  const domain = 'name.test'
  const stopAt: Array<[string, NameWorld['name']]> = [
    ['CF NS', {}],
    ['GG DS', {}],
    ['CF DS', { 'CF NS': SERVFAIL }],
    ['CF NS random', { 'CF NS': nodata('test') }],
    ['CF TXT', { 'CF NS': nsRecords(domain) }],
  ]

  for (const [stop, name] of stopAt) {
    const controller = new AbortController()
    const stages: CheckStage[] = []
    const requests = mockDns(({ key, name: asked, init }) => {
      const label = asked === domain || asked.startsWith('_for-sale.') ? key : `${key} random`
      if (label !== stop) return name?.[key]
      queueMicrotask(() => controller.abort())
      return hang(init)
    })
    await assert.rejects(
      checkDomainAvailability(domain, ACTIVE_DOH_PROVIDERS, controller.signal, (state: ProgressState) =>
        stages.push(state.stage),
      ),
      stop,
    )
    const count = requests.length
    await new Promise(resolve => setTimeout(resolve, 5))
    assert.equal(requests.length, count, stop)
    assert.equal(stages.at(-1), CheckStage.CANCELLED, stop)
  }
})

test('aborting before the start or during a retry pause sends no new query', async () => {
  const requests = mockDns(() => TIMEOUT)
  await assert.rejects(checkDomainAvailability('name.test', ACTIVE_DOH_PROVIDERS, AbortSignal.abort()))
  assert.equal(requests.length, 0)

  const controller = new AbortController()
  setTimeout(() => controller.abort(), 20)
  await assert.rejects(checkDomainAvailability('name.test', ACTIVE_DOH_PROVIDERS, controller.signal))
  assert.equal(requests.length, 1)
})

test('every Google query hides the visitor network, and Cloudflare gets no extra parameter', async () => {
  const wildcard = await check('name.ph', phWorld())
  const free = await check('name.test', {})
  const taken = await check('name.test', { name: { 'CF NS': TIMEOUT, 'GG NS': nsRecords('name.test') } })
  const requests = [...wildcard.requests, ...free.requests, ...taken.requests]

  const seen = new Set(requests.filter(request => request.provider === 'GG').map(request => request.key))
  assert.deepEqual([...seen].sort(), ['GG A', 'GG DS', 'GG NS', 'GG TXT'])
  requests.forEach(({ provider, url }) => {
    assert.equal(url.searchParams.get('edns_client_subnet'), provider === 'GG' ? '0.0.0.0/0' : null)
  })
})

// Every mix of answers from two resolvers, with either one first. The expected
// properties are written from the rules, not from the code: what was asked and
// what came back must justify the verdict.
test('no mix of answers breaks the rules', { timeout: 30_000 }, async () => {
  const NS_REPLIES = ['own', 'registry-empty', 'odd', 'nx', 'servfail', 'refused', 'timeout'] as const
  const DS_REPLIES = ['own', 'registry-empty', 'nx', 'servfail', 'timeout'] as const
  const ENDINGS = ['nx', 'servfail', 'timeout', 'wildcard-same', 'wildcard-different', 'wildcard-no-address'] as const
  type Reply = (typeof NS_REPLIES)[number]
  interface Scenario {
    replies: Record<string, Reply>
    ending: (typeof ENDINGS)[number]
  }

  const scenarios: Scenario[] = []
  for (const cfNs of NS_REPLIES)
    for (const cfDs of DS_REPLIES)
      for (const ggNs of NS_REPLIES)
        for (const ggDs of DS_REPLIES)
          for (const ending of ENDINGS)
            scenarios.push({ replies: { 'CF NS': cfNs, 'CF DS': cfDs, 'GG NS': ggNs, 'GG DS': ggDs }, ending })

  const reply = (kind: Reply, name: string, key: string): MockReply =>
    ({
      own: key.endsWith('NS') ? nsRecords(name) : dsRecord(name),
      'registry-empty': nodata('test'),
      odd: baseResponse(DNS_STATUS_NOERROR),
      nx: NX,
      servfail: SERVFAIL,
      refused: REFUSED,
      timeout: TIMEOUT,
    })[kind]

  // Names look like s12-cf.test: scenario 12, Cloudflare first. Any other name
  // is a random one, which cannot carry a scenario, so the endings run in turn.
  let currentEnding: Scenario['ending'] = 'nx'
  const asked = new Map<string, string[]>()
  mockDns(({ key, name }) => {
    if (name.startsWith('_for-sale.')) return NX
    const scenario = scenarios[Number(/^s(\d+)-/.exec(name)?.[1])]
    if (scenario) asked.set(name, [...(asked.get(name) ?? []), key])

    if (key.endsWith(' A')) {
      if (currentEnding === 'wildcard-no-address') return nodata('test')
      const isDifferent = scenario && currentEnding === 'wildcard-different'
      return answer(name, DNS_RECORD_TYPE_A, isDifferent ? '198.51.100.7' : '192.0.2.42')
    }
    if (scenario) return reply(scenario.replies[key]!, name, key)
    if (currentEnding === 'servfail') return SERVFAIL
    if (currentEnding === 'timeout') return TIMEOUT
    return currentEnding === 'nx' ? NX : nodata('test')
  })

  const seen = new Set<string>()

  for (const ending of ENDINGS) {
    currentEnding = ending
    const batch = scenarios.flatMap((scenario, id) =>
      scenario.ending === ending ? (['cf', 'gg'] as const).map(order => ({ scenario, id, order })) : [],
    )
    await Promise.all(
      batch.map(async ({ scenario, id, order }) => {
        const domain = `s${id}-${order}.test`
        const providers = order === 'cf' ? ACTIVE_DOH_PROVIDERS : ACTIVE_DOH_PROVIDERS.toReversed()
        const result = await checkDomainAvailability(domain, providers)
        const label = `${order} first, ${JSON.stringify(scenario)} -> ${result.status}`
        const keys = new Set(asked.get(domain))
        const got = (key: string) => (keys.has(key) ? scenario.replies[key] : undefined)
        const isWildcard = ending.startsWith('wildcard')

        const isProven =
          ['CF NS', 'CF DS', 'GG NS', 'GG DS'].some(key => got(key) === 'own') ||
          (ending === 'nx' && ['CF NS', 'CF DS', 'GG NS', 'GG DS'].some(key => got(key) === 'registry-empty'))
        const saysNoSuchName = (provider: string) => got(`${provider} NS`) === 'nx' || got(`${provider} DS`) === 'nx'
        const bothSayNoSuchName = saysNoSuchName('CF') && saysNoSuchName('GG')
        const looksRandom =
          ending === 'wildcard-same' && got('CF NS') === 'registry-empty' && got('GG NS') === 'registry-empty'

        assert.equal(result.error, false, label)
        assert.equal(result.status === REGISTERED, isProven, label)
        if (result.status === AVAILABLE) assert.ok(bothSayNoSuchName || looksRandom, label)
        assert.equal(result.status === INDETERMINATE, result.unsureReason !== undefined, label)
        if (result.wildcardDetected !== undefined) assert.equal(result.wildcardDetected, isWildcard, label)

        // Nothing is left on the table: agreement always gives an answer.
        const first = order === 'cf' ? 'CF' : 'GG'
        const second = order === 'cf' ? 'GG' : 'CF'
        const { replies } = scenario
        if (replies[`${first} NS`] === 'own') assert.equal(result.status, REGISTERED, label)
        if (replies[`${first} NS`] === 'nx' && replies[`${second} DS`] === 'nx')
          assert.equal(result.status, AVAILABLE, label)
        const isAnyDsSigned = replies['CF DS'] === 'own' || replies['GG DS'] === 'own'
        const isFirstUnclear = ['odd', 'servfail', 'refused'].includes(replies[`${first} NS`]!)
        if (isFirstUnclear && isAnyDsSigned && ending === 'nx') assert.equal(result.status, REGISTERED, label)
        if (!Object.values(replies).includes('timeout') && ending !== 'timeout')
          assert.notEqual(result.unsureReason, 'no-answer', label)

        // At most: NS and DS at both resolvers, one retry, and the address at both.
        assert.ok((asked.get(domain) ?? []).length <= 7, label)
        seen.add(`${result.status} ${result.unsureReason ?? ''} ${isWildcard}`)
      }),
    )
  }

  assert.equal(asked.size, scenarios.length * 2)
  // Every kind of verdict came up, so the properties above were really tested.
  assert.deepEqual([...seen].sort(), [
    'available  false',
    'available  true',
    'indeterminate cannot-tell false',
    'indeterminate cannot-tell true',
    'indeterminate no-answer false',
    'indeterminate no-answer true',
    'registered  false',
    'registered  true',
  ])
})

test('classifies fetch failures by provider health category', () => {
  assert.equal(handleError(TIMEOUT).category, ErrorCategory.TIMEOUT)
  assert.equal(handleError(new Error('DNS query timeout')).category, ErrorCategory.TIMEOUT)
  assert.equal(handleError(new TypeError('fetch failed')).category, ErrorCategory.NETWORK)
  assert.equal(handleError(new TypeError('Failed to fetch')).category, ErrorCategory.NETWORK)
  assert.equal(handleError(new TypeError('Load failed')).category, ErrorCategory.NETWORK)

  const http = handleError(new Error('HTTP Error: 503 Service Unavailable'))
  assert.equal(http.category, ErrorCategory.DNS_ERROR)
  assert.match(http.message, /503/)
})

test('resolveTld matches multi-label public suffixes', () => {
  assert.equal(resolveTld('mybiz.co.uk'), 'co.uk')
  assert.equal(resolveTld('example.com'), 'com')
  assert.equal(resolveTld('site.io'), 'io')
  assert.equal(resolveTld(''), null)
  assert.equal(resolveTld('singleword'), null)
})

test('the worker checks 25 names at a time and keeps its message protocol', async () => {
  interface WorkerMessage {
    type: string
    result?: DomainResult
    progressState?: ProgressState
  }
  const messages: WorkerMessage[] = []
  const scope: { postMessage: (message: WorkerMessage) => void; onmessage?: (event: unknown) => Promise<void> } = {
    postMessage: message => messages.push(message),
  }
  vi.stubGlobal('self', scope)
  await import('~/composables/domainCheck.worker')

  let running = 0
  let most = 0
  mockDns(async () => {
    most = Math.max(most, ++running)
    await new Promise(resolve => setTimeout(resolve, 1))
    running--
    return NX
  })
  const tlds = Array.from({ length: 60 }, (_, index) => `.t${index}`)
  await scope.onmessage!({ data: { domains: tlds.map(tld => `name${tld}`) } })

  assert.equal(most, 25)
  const results = messages.filter(message => message.type === 'single_result').map(message => message.result!)
  assert.deepEqual(results.map(result => result.domain).sort(), tlds.map(tld => `name${tld}`).sort())
  assert.ok(results.every(result => result.status === AVAILABLE))

  const last = messages.at(-1)!
  assert.equal(last.type, 'progress')
  assert.equal(last.progressState?.stage, CheckStage.COMPLETE)
  assert.equal(last.progressState?.domainsProcessed, 60)
  assert.deepEqual(last.progressState?.providers, [
    { url: PROVIDERS.cloudflare.baseUrl, name: 'Cloudflare', active: true },
    { url: PROVIDERS.google.baseUrl, name: 'Google', active: true },
  ])
  // Only the last progress message may end the run on the page.
  const complete = messages.filter(message => message.progressState?.stage === CheckStage.COMPLETE)
  assert.equal(complete.length, 1)
})

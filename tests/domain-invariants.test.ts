import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'
import checkDomainAvailability from '~/composables/domain/checker'
import {
  decideStatus,
  provesExistence,
  type NameAnswer,
  type NameFacts,
} from '~/composables/domain/analysis/interpretation'
import { DomainAvailabilityStatus, type DnsOutcome, type DomainResult } from '~/composables/domain/types'

// Simulates many DNS situations and checks the promises that matter most:
// a registered name is never shown as free, a free name is never shown as
// registered, and "free" always rests on two resolvers. The random numbers are
// seeded, so a failure repeats.

type World =
  | 'free'
  | 'healthy'
  | 'broken-nameservers'
  // Registered without nameservers.
  | 'held-in-registry-zone'
  | 'wildcard-free'
  | 'wildcard-healthy'
  // Registered without nameservers, or with an address of its own in the
  // registry's zone, on an ending that answers for every name.
  | 'wildcard-held'
  | 'wildcard-own-address'
interface Resolver {
  // Still has the answer from before the name was registered.
  stale: boolean
  // Chance that a query fails, or gets a server failure.
  failure: number
  serverFailure: number
}

const PROVIDERS = [
  { name: 'A', baseUrl: 'https://a.test/q', headers: {} },
  { name: 'B', baseUrl: 'https://b.test/q', headers: {} },
]
// DNS alone can settle these. The other taken names may end as unsure.
const PROVABLY_TAKEN: World[] = ['healthy', 'broken-nameservers', 'held-in-registry-zone', 'wildcard-healthy']
const TAKEN: World[] = [...PROVABLY_TAKEN, 'wildcard-held', 'wildcard-own-address']
const FREE: World[] = ['free', 'wildcard-free']

const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const answer = (world: World, resolver: Resolver, name: string, type: number, domain: string) => {
  const suffix = domain.split('.').slice(1).join('.')
  const isWildcard = world.startsWith('wildcard')
  const registryNodata = { Status: 0, Authority: [{ name: `${suffix}.`, type: 6, TTL: 60, data: 'registry' }] }
  const nobodyHasIt = isWildcard
    ? type === 1
      ? { Status: 0, Answer: [{ name, type: 1, TTL: 60, data: '192.0.2.1' }] }
      : registryNodata
    : { Status: 3 }

  if (name !== domain || resolver.stale || FREE.includes(world)) return nobodyHasIt
  if (world === 'wildcard-own-address' && type === 1) {
    return { Status: 0, Answer: [{ name, type: 1, TTL: 60, data: '198.51.100.9' }] }
  }
  if (type === 43 || world === 'held-in-registry-zone' || world === 'wildcard-held') return registryNodata
  if (world === 'wildcard-own-address') return registryNodata
  if (world === 'broken-nameservers') return { Status: 2 }
  if (type === 2) return { Status: 0, Answer: [{ name, type: 2, TTL: 60, data: 'ns1.host.test.' }] }
  if (type === 1) return { Status: 0, Answer: [{ name, type: 1, TTL: 60, data: '198.51.100.7' }] }
  return { Status: 0 }
}

const run = async (world: World, resolvers: [Resolver, Resolver], random: () => number): Promise<DomainResult> => {
  const domain = world.startsWith('wildcard') ? 'lumen.ph' : 'lumen.com'
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input)
    const resolver = url.host === 'a.test' ? resolvers[0] : resolvers[1]
    // HTTP 400 is a failure that is not retried, so the test needs no waiting.
    if (random() < resolver.failure) return new Response('', { status: 400 })
    const name = url.searchParams.get('name') ?? ''
    const body =
      random() < resolver.serverFailure
        ? { Status: 2 }
        : answer(world, resolver, name, Number(url.searchParams.get('type')), domain)
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/dns-json' } })
  }) as typeof fetch
  try {
    return await checkDomainAvailability(domain, PROVIDERS)
  } finally {
    globalThis.fetch = originalFetch
  }
}

const hasFault = (resolvers: Resolver[]): boolean =>
  resolvers.some(resolver => resolver.stale) &&
  resolvers.some(resolver => !resolver.stale && resolver.failure + resolver.serverFailure > 0)

const healthy: Resolver = { stale: false, failure: 0, serverFailure: 0 }

test('without faults every situation gets its right answer', async () => {
  for (const world of [...TAKEN, ...FREE]) {
    const result = await run(world, [healthy, healthy], () => 0.5)
    const expected = FREE.includes(world)
      ? DomainAvailabilityStatus.AVAILABLE
      : PROVABLY_TAKEN.includes(world)
        ? DomainAvailabilityStatus.REGISTERED
        : DomainAvailabilityStatus.INDETERMINATE
    assert.equal(result.status, expected, world)
  }
})

test('one stale resolver never hides a registered name, whichever it is', async () => {
  for (const world of TAKEN) {
    for (const stale of [0, 1]) {
      const resolvers = [0, 1].map(index => ({ ...healthy, stale: index === stale })) as [Resolver, Resolver]
      const { status } = await run(world, resolvers, () => 0.5)
      const about = `${world}, resolver ${stale} is stale`
      if (PROVABLY_TAKEN.includes(world)) assert.equal(status, DomainAvailabilityStatus.REGISTERED, about)
      else assert.notEqual(status, DomainAvailabilityStatus.AVAILABLE, about)
    }
  }
})

test('random faults never turn a taken name free or a free name taken', async () => {
  const random = createRandom(20261224)
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)]!
  const statuses = new Map<string, number>()

  for (let index = 0; index < 4000; index++) {
    const world = pick([...TAKEN, ...FREE])
    const stale = pick([-1, 0, 1])
    const resolvers = [0, 1].map(position => ({
      stale: position === stale,
      failure: pick([0, 0, 0.3, 1]),
      serverFailure: pick([0, 0, 0.3, 1]),
    })) as [Resolver, Resolver]
    const result = await run(world, resolvers, random)
    const about = `case ${index}: ${world}, ${JSON.stringify(resolvers)}\n${result.confidenceReasons.join('\n')}`

    const seen = `${FREE.includes(world) ? 'free' : 'taken'} as ${result.status}`
    statuses.set(seen, (statuses.get(seen) ?? 0) + 1)

    // Known limit: on a wildcard ending, a name without nameservers differs
    // from a free one only in its address. When one resolver has an old answer
    // and the other gives no address, nothing shows the difference.
    const isBeyondDns = !PROVABLY_TAKEN.includes(world) && TAKEN.includes(world) && hasFault(resolvers)
    if (isBeyondDns) assert.notEqual(result.status, DomainAvailabilityStatus.REGISTERED, about)
    else if (TAKEN.includes(world)) assert.notEqual(result.status, DomainAvailabilityStatus.AVAILABLE, about)
    else assert.notEqual(result.status, DomainAvailabilityStatus.REGISTERED, about)

    if (result.status === DomainAvailabilityStatus.AVAILABLE) {
      const agreeing = (result.evidence ?? []).filter(
        item => item.outcome === 'no-such-name' || item.outcome === 'not-delegated',
      )
      assert.equal(new Set(agreeing.map(item => item.provider)).size, 2, about)
    }
    if (result.status === DomainAvailabilityStatus.INDETERMINATE) assert.ok(result.unsureReason, about)
  }

  // The faults must not be so heavy that everything ends as unsure.
  for (const seen of ['free as available', 'taken as registered', 'free as indeterminate', 'taken as indeterminate']) {
    assert.ok((statuses.get(seen) ?? 0) > 100, `${seen}: ${statuses.get(seen)}`)
  }
})

test('the rules hold for any mix of answers, also impossible ones', () => {
  const random = createRandom(7)
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)]!
  const outcomes: DnsOutcome[] = [
    'delegated',
    'exists',
    'not-delegated',
    'no-such-name',
    'server-failure',
    'other-error',
    'no-answer',
  ]

  for (let index = 0; index < 20_000; index++) {
    const answers: NameAnswer[] = Array.from({ length: Math.floor(random() * 5) }, () => {
      const recordType = pick(['NS', 'DS'] as const)
      const outcome = pick(recordType === 'DS' ? outcomes.slice(1) : outcomes)
      return { provider: pick(['A', 'B']), recordType, outcome, signed: random() < 0.5 }
    })
    const facts: NameFacts = {
      domain: 'lumen.test',
      answers,
      wildcard: pick([true, false, undefined]),
      sharesWildcardAddress: pick([true, false, undefined]),
      testFailed: pick([true, false]),
      thirdLevelOnlyZone: pick([null, null, 'com.test']),
    }
    const verdict = decideStatus(facts)
    const about = JSON.stringify({ facts, verdict })

    const isProven = answers.some(answer => provesExistence(answer, facts.wildcard))
    assert.equal(verdict.status === DomainAvailabilityStatus.REGISTERED, isProven, about)

    if (verdict.status === DomainAvailabilityStatus.AVAILABLE) {
      const saying = (outcome: DnsOutcome) =>
        new Set(answers.filter(answer => answer.outcome === outcome).map(answer => answer.provider)).size
      const isWildcardFree =
        facts.wildcard === true && facts.sharesWildcardAddress === true && saying('not-delegated') === 2
      assert.ok(isWildcardFree || (saying('no-such-name') === 2 && saying('not-delegated') === 0), about)
      assert.equal(saying('exists'), 0, about)
      assert.equal(facts.thirdLevelOnlyZone, null, about)
    }

    assert.equal(verdict.status === DomainAvailabilityStatus.INDETERMINATE, verdict.unsureReason !== undefined, about)

    // The order of the answers changes nothing.
    const reversed = decideStatus({ ...facts, answers: [...answers].reverse() })
    assert.equal(reversed.status, verdict.status, about)
    assert.equal(reversed.unsureReason, verdict.unsureReason, about)
  }
})

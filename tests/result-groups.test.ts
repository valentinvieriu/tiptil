import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DnsEvidence, type DomainResult } from '~/composables/domain/types'
import { getSilentProviders, groupResults, splitTaken, splitUnsureByCause } from '~/utils/resultGroups'

const { AVAILABLE, REGISTERED, RESERVED, INDETERMINATE, ERROR } = DomainAvailabilityStatus

const make = (overrides: Partial<DomainResult> = {}): DomainResult => ({
  domain: 'lumen.store',
  status: INDETERMINATE,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
  ...overrides,
})

const domains = (results: DomainResult[]) => results.map(result => result.domain)

test('every status lands in the list that fits it, and nothing that has an owner reads as free', () => {
  const groups = groupResults([
    make({ domain: 'lumen.a', status: AVAILABLE }),
    make({ domain: 'lumen.b', status: AVAILABLE, rdapVerification: { status: 'not_found', checkedAt: '' } }),
    make({ domain: 'lumen.c', status: AVAILABLE, rdapVerification: { status: 'error', checkedAt: '' } }),
    make({ domain: 'lumen.d' }),
    make({ domain: 'lumen.e', status: ERROR, error: true }),
    make({ domain: 'lumen.f', status: REGISTERED }),
    make({ domain: 'lumen.g', status: REGISTERED, forSale: {} }),
    make({ domain: 'lumen.h', status: RESERVED }),
  ])
  assert.deepEqual(domains(groups.free), ['lumen.a', 'lumen.b', 'lumen.c'])
  assert.deepEqual(domains(groups.unclear), ['lumen.d', 'lumen.e'])
  assert.deepEqual(domains(groups.taken), ['lumen.f', 'lumen.g', 'lumen.h'])
})

test('unsure rows split by cause and keep their order', () => {
  const split = splitUnsureByCause([
    make({ domain: 'lumen.a', unsureReason: 'no-answer' }),
    make({ domain: 'lumen.b', unsureReason: 'cannot-tell' }),
    make({ domain: 'lumen.c', status: ERROR, error: true }),
  ])
  assert.deepEqual(domains(split['no-answer']), ['lumen.a', 'lumen.c'])
  assert.deepEqual(domains(split['cannot-tell']), ['lumen.b'])
})

test('taken rows come as expiring, for sale, parked, taken, reserved, without empty parts', () => {
  const taken = (domain: string, overrides: Partial<DomainResult> = {}) =>
    make({ domain, status: REGISTERED, ...overrides })
  const rows = [
    make({ domain: 'lumen.dev', status: RESERVED }),
    taken('lumen.com'),
    taken('lumen.app', { isParkedByNs: true }),
    taken('lumen.net'),
    taken('lumen.xyz', { isParkedByNs: true, forSale: { price: 'EUR 900' } }),
    taken('lumen.io', { rdapVerification: { status: 'found', checkedAt: '', phase: 'pending-delete' } }),
  ]
  assert.deepEqual(
    splitTaken(rows).map(part => [part.tone, domains(part.results)]),
    [
      ['expiring', ['lumen.io']],
      ['forsale', ['lumen.xyz']],
      ['parked', ['lumen.app']],
      ['taken', ['lumen.com', 'lumen.net']],
      ['reserved', ['lumen.dev']],
    ],
  )
  assert.deepEqual(
    splitTaken([taken('lumen.com')]).map(part => part.tone),
    ['taken'],
  )
})

test('a DNS service is called silent against the names it was asked about, not all names', () => {
  const ns = (outcome: DnsEvidence['outcome']): DnsEvidence => ({ provider: 'Cloudflare', recordType: 'NS', outcome })
  const ds = (outcome: DnsEvidence['outcome']): DnsEvidence => ({ provider: 'Google', recordType: 'DS', outcome })
  const settled = Array.from({ length: 20 }, () => make({ status: REGISTERED, evidence: [ns('delegated')] }))
  const googleDown = Array.from({ length: 3 }, () => make({ evidence: [ns('no-such-name'), ds('no-answer')] }))

  assert.deepEqual(getSilentProviders([...settled, ...googleDown]), ['Google'])
  assert.deepEqual(getSilentProviders([...settled, ...googleDown.slice(1)]), [], 'two names are too few to judge')
  // An answer to any question about a name counts as an answer.
  const slow = Array.from({ length: 4 }, () => make({ evidence: [ds('no-answer'), ds('no-such-name')] }))
  assert.deepEqual(getSilentProviders(slow), [])
})

import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DnsEvidence, type DomainResult } from '~/composables/domain/types'
import {
  countTones,
  describeTally,
  getSilentProviders,
  groupResults,
  pickBest,
  summarizeResults,
} from '~/utils/resultGroups'
import type { BoardTone } from '~/utils/resultPresentation'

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

test('"none free" needs an answer for every ending', () => {
  const tally = (...tones: BoardTone[]) => describeTally(countTones(tones))
  assert.equal(tally('taken', 'parked', 'reserved'), 'none free')
  assert.equal(tally('taken', 'unclear', 'error'), '2 unsure')
  assert.equal(tally('free', 'confirmed', 'unclear', 'taken'), '2 free')
  assert.equal(tally('free', 'pending', 'taken', 'skipped'), '2 of 4')
  assert.equal(tally('skipped', 'skipped'), 'not checked')
  assert.equal(tally('skipped', 'taken'), '1 of 2 checked')
})

test('the summary counts by what to do next, and names the taken ones that can still come free', () => {
  const taken = (overrides: Partial<DomainResult> = {}) => make({ status: REGISTERED, ...overrides })
  assert.equal(
    summarizeResults([
      make({ status: AVAILABLE }),
      make(),
      taken(),
      taken({ isParkedByNs: true }),
      taken({ forSale: {} }),
    ]),
    '1 free, 1 unsure, 3 taken (1 for sale, 1 parked)',
  )
  assert.equal(summarizeResults([]), '')
  assert.equal(summarizeResults([taken()], 1), '1 taken, 1 not checked')
  assert.equal(summarizeResults([taken()]), 'none free, 1 taken')
  assert.equal(summarizeResults([make(), taken()]), '1 unsure, 1 taken')
})

test('a name opens at its first free domain, or else at the closest thing to one', () => {
  const taken = make({ domain: 'lumen.com', status: REGISTERED })
  const sale = make({ domain: 'lumen.net', status: REGISTERED, forSale: {} })
  const unsure = make({ domain: 'lumen.ph' })
  const free = make({ domain: 'lumen.io', status: AVAILABLE })
  assert.equal(pickBest([taken, sale, unsure, free])?.domain, 'lumen.io')
  assert.equal(pickBest([taken, sale, unsure])?.domain, 'lumen.ph')
  assert.equal(pickBest([taken, sale])?.domain, 'lumen.net')
  assert.equal(pickBest([taken])?.domain, 'lumen.com')
  assert.equal(pickBest([]), undefined)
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

import test from 'node:test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DomainResult } from '../composables/domain/types'
import {
  compareTlds,
  describeResult,
  getResultAction,
  getResultTone,
  getUnsureCause,
  isRoutineResult,
  splitDomain,
} from '../utils/resultPresentation'

const makeResult = (overrides: Partial<DomainResult> = {}): DomainResult => ({
  domain: 'lumen.store',
  status: DomainAvailabilityStatus.AVAILABLE,
  error: false,
  link: 'https://www.namecheap.com/domains/registration/results/?domain=lumen.store',
  confidenceReasons: [],
  isParkedByNs: false,
  isParkedByTxt: false,
  providerStatuses: [
    { name: 'Google', ok: true },
    { name: 'Cloudflare', ok: true },
  ],
  ...overrides,
})

test('RDAP "not found" upgrades a DNS-free result to registry-confirmed', () => {
  assert.equal(getResultTone(makeResult()), 'free')
  assert.equal(
    getResultTone(makeResult({ rdapVerification: { status: 'not_found', checkedAt: '' } })),
    'confirmed'
  )
})

test('parked names read as parked unless RDAP confirmed the registration', () => {
  const parked = makeResult({ status: DomainAvailabilityStatus.REGISTERED, isParkedByNs: true })
  assert.equal(getResultTone(parked), 'parked')
  assert.equal(getResultTone({ ...parked, rdapVerification: { status: 'found', checkedAt: '' } }), 'taken')
})

test('indeterminate and error results never read as free', () => {
  assert.equal(getResultTone(makeResult({ status: DomainAvailabilityStatus.INDETERMINATE })), 'unclear')
  assert.equal(getResultTone(makeResult({ status: DomainAvailabilityStatus.ERROR })), 'error')
})

test('resolver names in the reason are stable regardless of primary order', () => {
  const reason = describeResult(makeResult())
  assert.match(reason, /^Cloudflare and Google have no record of this domain/)
})

test('third-level-only registries explain where names are actually sold', () => {
  const reason = describeResult(makeResult({
    domain: 'lumen.br',
    status: DomainAvailabilityStatus.INDETERMINATE,
  }))
  assert.equal(reason, 'The .br registry sells domains like lumen.com.br, not lumen.br.')
})

test('wildcard and resolver failures get their own unclear explanations', () => {
  assert.match(
    describeResult(makeResult({ status: DomainAvailabilityStatus.INDETERMINATE, wildcardDetected: true })),
    /wildcard/
  )
  assert.match(
    describeResult(makeResult({
      status: DomainAvailabilityStatus.INDETERMINATE,
      providerStatuses: [{ name: 'Google', ok: false }, { name: 'Cloudflare', ok: true }],
    })),
    /^Google did not answer/
  )
})

test('unsure results are split by cause, first matching rule wins', () => {
  const unsure = (overrides: Partial<DomainResult> = {}) =>
    makeResult({ status: DomainAvailabilityStatus.INDETERMINATE, ...overrides })
  const googleDown = [{ name: 'Google', ok: false }, { name: 'Cloudflare', ok: true }]

  assert.equal(getUnsureCause(unsure({ domain: 'lumen.br' })), 'not-sold-here')
  assert.equal(getUnsureCause(unsure({ domain: 'lumen.br', providerStatuses: googleDown })), 'not-sold-here')
  assert.equal(getUnsureCause(unsure({ wildcardDetected: true, providerStatuses: googleDown })), 'cannot-tell')
  assert.equal(getUnsureCause(unsure({ providerStatuses: googleDown })), 'no-answer')
  assert.equal(getUnsureCause(makeResult({ status: DomainAvailabilityStatus.ERROR, error: true, providerStatuses: undefined })), 'no-answer')
  assert.equal(getUnsureCause(unsure()), 'cannot-tell')
  assert.equal(
    getUnsureCause(unsure({ providerStatuses: googleDown, rdapVerification: { status: 'error', checkedAt: '2026-12-05T00:00:00Z' } })),
    'cannot-tell',
    'after a registry lookup, re-asking DNS is not the next step',
  )
})

test('transient RDAP failures point the user at a retry', () => {
  const reason = describeResult(makeResult({
    status: DomainAvailabilityStatus.INDETERMINATE,
    rdapVerification: { status: 'rate_limited', checkedAt: '' },
  }))
  assert.match(reason, /too many requests/)
})

test('only unremarkable rows are treated as routine', () => {
  assert.equal(isRoutineResult(makeResult(), 'supported'), true)
  // Unsupported RDAP changes what the user should do, so it must be shown.
  assert.equal(isRoutineResult(makeResult(), 'unsupported'), false)
  assert.equal(isRoutineResult(makeResult({ status: DomainAvailabilityStatus.REGISTERED })), true)
  assert.equal(isRoutineResult(makeResult({ status: DomainAvailabilityStatus.REGISTERED, isParkedByTxt: true })), false)
  assert.equal(isRoutineResult(makeResult({ status: DomainAvailabilityStatus.INDETERMINATE })), false)
})

test('primary action follows the tone', () => {
  assert.deepEqual(
    { label: getResultAction(makeResult()).label, emphasis: getResultAction(makeResult()).emphasis },
    { label: 'register', emphasis: 'primary' }
  )
  const parked = getResultAction(makeResult({ status: DomainAvailabilityStatus.REGISTERED, isParkedByNs: true }))
  assert.equal(parked.href, 'https://domainr.com/lumen.store')
  assert.equal(parked.emphasis, 'quiet')
})

test('endings sort in curated order and split on multi-label suffixes', () => {
  assert.deepEqual(['.xyz', '.io', '.com', '.de'].sort(compareTlds), ['.com', '.io', '.xyz', '.de'])
  assert.deepEqual(splitDomain('lumen.co.uk'), { label: 'lumen', tld: '.co.uk' })
})

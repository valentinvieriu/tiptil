import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import {
  compareTlds,
  describeResult,
  getEvidenceFacts,
  getResultAction,
  getResultMeaning,
  getResultTone,
  getSoldAsName,
  getUnsureCause,
  isRoutineResult,
  parseResolverAnswers,
  splitDomain,
} from '~/utils/resultPresentation'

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
  assert.equal(getResultTone(makeResult({ rdapVerification: { status: 'not_found', checkedAt: '' } })), 'confirmed')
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
  const reason = describeResult(
    makeResult({
      domain: 'lumen.br',
      status: DomainAvailabilityStatus.INDETERMINATE,
    }),
  )
  assert.equal(reason, 'The .br registry sells domains like lumen.com.br, not lumen.br.')
})

test('wildcard and resolver failures get their own unclear explanations', () => {
  assert.match(
    describeResult(makeResult({ status: DomainAvailabilityStatus.INDETERMINATE, wildcardDetected: true })),
    /wildcard/,
  )
  assert.match(
    describeResult(
      makeResult({
        status: DomainAvailabilityStatus.INDETERMINATE,
        providerStatuses: [
          { name: 'Google', ok: false },
          { name: 'Cloudflare', ok: true },
        ],
      }),
    ),
    /^Google did not answer/,
  )
})

test('unsure results are split by cause, first matching rule wins', () => {
  const unsure = (overrides: Partial<DomainResult> = {}) =>
    makeResult({ status: DomainAvailabilityStatus.INDETERMINATE, ...overrides })
  const googleDown = [
    { name: 'Google', ok: false },
    { name: 'Cloudflare', ok: true },
  ]

  assert.equal(getUnsureCause(unsure({ domain: 'lumen.br' })), 'not-sold-here')
  assert.equal(getUnsureCause(unsure({ domain: 'lumen.br', providerStatuses: googleDown })), 'not-sold-here')
  assert.equal(getUnsureCause(unsure({ wildcardDetected: true, providerStatuses: googleDown })), 'cannot-tell')
  assert.equal(getUnsureCause(unsure({ providerStatuses: googleDown })), 'no-answer')
  assert.equal(
    getUnsureCause(makeResult({ status: DomainAvailabilityStatus.ERROR, error: true, providerStatuses: undefined })),
    'no-answer',
  )
  assert.equal(getUnsureCause(unsure()), 'cannot-tell')
  assert.equal(
    getUnsureCause(
      unsure({
        providerStatuses: googleDown,
        rdapVerification: { status: 'error', checkedAt: '2026-12-05T00:00:00Z' },
      }),
    ),
    'cannot-tell',
    'after a registry lookup, re-asking DNS is not the next step',
  )
})

test('transient RDAP failures point the user at a retry', () => {
  const reason = describeResult(
    makeResult({
      status: DomainAvailabilityStatus.INDETERMINATE,
      rdapVerification: { status: 'rate_limited', checkedAt: '' },
    }),
  )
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
    { label: 'register', emphasis: 'primary' },
  )
  const parked = getResultAction(makeResult({ status: DomainAvailabilityStatus.REGISTERED, isParkedByNs: true }))
  assert.equal(parked.href, 'https://domainr.com/lumen.store')
  assert.equal(parked.emphasis, 'quiet')
})

test('endings sort in curated order and split on multi-label suffixes', () => {
  assert.deepEqual(['.xyz', '.io', '.com', '.de'].sort(compareTlds), ['.com', '.io', '.xyz', '.de'])
  assert.deepEqual(splitDomain('lumen.co.uk'), { label: 'lumen', tld: '.co.uk' })
})

const DNS_LOG = [
  'Provider Cloudflare (Primary) (NS): Non-Existent Domain',
  'Provider Cloudflare (Primary) (SOA): Non-Existent Domain',
  'Provider Google (NS): Non-Existent Domain',
  'Provider Google (SOA): Non-Existent Domain',
  ' -> DNSSEC validated (AD flag).',
]

test('resolver log lines become one plain answer per resolver', () => {
  assert.deepEqual(
    parseResolverAnswers(DNS_LOG).map(a => `${a.name}: ${a.summary}`),
    ['Cloudflare: no such domain', 'Google: no such domain'],
  )
  const answers = parseResolverAnswers([
    'Provider Cloudflare (NS): No Error',
    'Provider Cloudflare (SOA): Non-Existent Domain',
    'Provider Google (NS): Error - Request timed out',
    'Provider Google (SOA): Error - Request timed out',
  ])
  assert.deepEqual(
    answers.map(a => a.summary),
    ['found the name', 'no answer (timed out)'],
  )
})

test('the first fact says what each resolver said, and falls back when the log is unreadable', () => {
  const facts = getEvidenceFacts(makeResult({ confidenceReasons: DNS_LOG }))
  assert.equal(facts[0]?.term, 'What DNS said')
  assert.equal(facts[0]?.detail, 'Cloudflare: no such domain · Google: no such domain')

  const fallback = getEvidenceFacts(makeResult({ confidenceReasons: ['something new'] }))
  assert.equal(fallback[0]?.term, 'DNS services')
  assert.equal(fallback[0]?.detail, 'Cloudflare answered · Google answered')
})

test('facts only show what applies to the tone', () => {
  const terms = (r: DomainResult) => getEvidenceFacts(r).map(f => f.term)
  assert.ok(!terms(makeResult()).includes('Parking'))
  assert.ok(!terms(makeResult()).includes('Wildcard DNS'))
  assert.ok(terms(makeResult({ wildcardDetected: false })).includes('Wildcard DNS'))
  const taken = makeResult({ status: DomainAvailabilityStatus.REGISTERED })
  assert.ok(terms(taken).includes('Parking'))
  const registry = getEvidenceFacts(taken).find(f => f.term === 'Registry (RDAP)')
  assert.match(registry!.detail, /^Not asked\. tiptil asks the registry only about names that look free/)
  assert.equal(getEvidenceFacts(makeResult()).find(f => f.term === 'Signed answer (DNSSEC)')!.detail, 'No')
})

test('unsure rows explain their own cause', () => {
  const unsure = (overrides: Partial<DomainResult>) =>
    makeResult({ status: DomainAvailabilityStatus.INDETERMINATE, ...overrides })

  const noAnswer = unsure({
    providerStatuses: [
      { name: 'Google', ok: false },
      { name: 'Cloudflare', ok: true },
    ],
  })
  assert.equal(getResultMeaning(noAnswer), 'The DNS services did not answer. Check this domain again.')
  assert.equal(getResultAction(noAnswer).quiet, true)

  const br = unsure({ domain: 'lumen.br' })
  assert.equal(getResultMeaning(br), 'The .br registry does not sell this name. It sells names such as lumen.com.br.')
  assert.equal(getSoldAsName(br), 'lumen.com.br')
  assert.equal(getResultAction(br).quiet, true)

  const cannotTell = unsure({})
  assert.match(getResultMeaning(cannotTell), /^DNS did not give a reliable answer/)
  assert.equal(getResultAction(cannotTell).quiet, undefined)
  assert.equal(getSoldAsName(cannotTell), null)
})

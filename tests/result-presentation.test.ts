import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import {
  DomainAvailabilityStatus,
  type DnsEvidence,
  type DomainResult,
  type RdapVerification,
} from '~/composables/domain/types'
import { readSavedDomains } from '~/composables/useShortlist'
import { describeAge } from '~/utils/age'
import {
  RESULT_TONES,
  TONE_HINTS,
  TONE_LABELS,
  TONE_MEANING,
  compareTlds,
  describeRegistryStop,
  describeCheck,
  describeResult,
  getEvidenceFacts,
  getForSaleOffer,
  getRegisterAction,
  getResultAction,
  getResultMeaning,
  getResultTone,
  getUnsureCause,
  splitDomain,
  summarizeEvidence,
} from '~/utils/resultPresentation'

const { AVAILABLE, REGISTERED, RESERVED, INDETERMINATE, ERROR } = DomainAvailabilityStatus

const cloudflare = (outcome: DnsEvidence['outcome']): DnsEvidence => ({
  provider: 'Cloudflare',
  recordType: 'NS',
  outcome,
})
const google = (outcome: DnsEvidence['outcome']): DnsEvidence => ({ provider: 'Google', recordType: 'DS', outcome })

const makeResult = (overrides: Partial<DomainResult> = {}): DomainResult => ({
  domain: 'lumen.store',
  status: AVAILABLE,
  error: false,
  link: 'https://www.namecheap.com/domains/registration/results/?domain=lumen.store',
  confidenceReasons: [],
  isParkedByNs: false,
  evidence: [cloudflare('no-such-name'), google('no-such-name')],
  ...overrides,
})

const rdap = (status: RdapVerification['status'], overrides: Partial<RdapVerification> = {}): RdapVerification => ({
  status,
  checkedAt: '2026-12-24T00:00:00Z',
  ...overrides,
})

const taken = (overrides: Partial<DomainResult> = {}) =>
  makeResult({ status: REGISTERED, link: 'http://lumen.store', evidence: [cloudflare('delegated')], ...overrides })
// Free in DNS, until the registry said otherwise.
const found = (overrides: Partial<RdapVerification> = {}) =>
  taken({
    evidence: [cloudflare('no-such-name'), google('no-such-name')],
    rdapVerification: rdap('found', overrides),
  })
const reserved = makeResult({
  status: RESERVED,
  rdapVerification: rdap('not_found', { reservedNote: 'This name is reserved by the registry.' }),
})

const fact = (result: DomainResult, term: string) => getEvidenceFacts(result).find(item => item.term === term)

test('each tone has a label, a hint and a meaning, and none of them is "premium"', () => {
  RESULT_TONES.forEach(tone => assert.ok(TONE_LABELS[tone] && TONE_HINTS[tone] && TONE_MEANING[tone], tone))
  assert.ok(!('premium' in TONE_LABELS))
})

test('RDAP "not found" upgrades a DNS-free result to registry-confirmed', () => {
  assert.equal(getResultTone(makeResult()), 'free')
  assert.equal(getResultTone(makeResult({ rdapVerification: rdap('not_found') })), 'confirmed')
})

test('confirmed free still warns about reserved names and higher prices at checkout', () => {
  const meaning = getResultMeaning(makeResult({ rdapVerification: rdap('not_found') }))
  assert.match(meaning, /reserved/)
  assert.match(meaning, /costs more/)
})

test('registered names are split into expiring, for sale, parked and taken', () => {
  assert.equal(getResultTone(taken()), 'taken')
  assert.equal(getResultTone(taken({ isParkedByNs: true })), 'parked')
  assert.equal(getResultTone(taken({ isParkedByNs: true, forSale: {} })), 'forsale')
  assert.equal(getResultTone(found({ phase: 'redemption' })), 'expiring')
  assert.equal(getResultTone(found({ phase: 'pending-delete' })), 'expiring')
  assert.equal(getResultTone(found({ phase: 'on-hold' })), 'taken')
  assert.equal(getResultTone({ ...found({ phase: 'redemption' }), forSale: {} }), 'expiring')
})

test('a reserved name, an unsure name and a failed check never read as free', () => {
  assert.equal(getResultTone(reserved), 'reserved')
  assert.equal(getResultTone(makeResult({ status: INDETERMINATE })), 'unclear')
  assert.equal(getResultTone(makeResult({ status: ERROR })), 'error')
})

test('a free row names the DNS services that really said "no such domain"', () => {
  assert.equal(describeResult(makeResult()), 'Cloudflare and Google have no record of this domain.')
  assert.equal(
    describeResult(makeResult({ evidence: [cloudflare('no-such-name')] })),
    'Cloudflare has no record of this domain.',
  )
})

test('a free row whose lookup failed stays likely free and says that the registry did not answer', () => {
  const failed = makeResult({ rdapVerification: rdap('error', { errorMessage: 'Failed to fetch' }) })
  assert.equal(getResultTone(failed), 'free')
  assert.equal(TONE_LABELS[getResultTone(failed)], 'likely free')
  assert.equal(describeResult(failed), 'The registry did not answer. It may limit requests. Ask again later.')
  assert.equal(fact(failed, 'Registry (RDAP)')!.detail, 'No answer. Ask again later')

  const limited = makeResult({ rdapVerification: rdap('rate_limited') })
  assert.match(describeResult(limited), /too many requests/)
})

test('a stopped batch says which names were left out, and that they did not change', () => {
  const one = describeRegistryStop(1, ['lumen.me'])
  assert.equal(one.title, 'A registry did not answer, so tiptil stopped asking it.')
  assert.equal(
    one.body,
    'It may limit how many requests you can send. tiptil did not ask about 1 domain (.me). Its result has not changed. Ask again later.',
  )

  const many = describeRegistryStop(
    2,
    ['.me', '.ai', '.info', '.live', '.studio'].map(tld => `lumen${tld}`),
  )
  assert.match(many.title, /^2 registries did not answer/)
  assert.match(many.body, /about 5 domains \(\.me, \.ai, \.info and 2 more\)\. Their results have not changed/)
})

test('a free row without a registry lookup points to the registrar', () => {
  // The .de registry does not answer browsers.
  const german = makeResult({ domain: 'lumen.de' })
  assert.match(describeResult(german), /offers no lookup/)
  assert.match(getResultMeaning(german), /The \.de registry offers no lookup/)
  assert.equal(fact(german, 'Registry (RDAP)')!.detail, 'No lookup offered for this ending')
  assert.match(getResultMeaning(makeResult()), /Ask the registry before you buy/)
  const learned = makeResult({ rdapVerification: rdap('unsupported') })
  assert.match(getResultMeaning(learned), /offers no lookup/)
})

test('the summary says which service found what', () => {
  const free = makeResult({ evidence: [cloudflare('no-such-name'), google('no-such-name')] })
  assert.equal(
    describeCheck([
      taken({ evidence: [cloudflare('delegated')] }),
      taken({ evidence: [cloudflare('no-such-name'), google('exists')] }),
      free,
    ]),
    'Cloudflare found an owner for 1 of 3. Google found one for 1 more. Google has no record of the free one either. Only the registry can be certain.',
  )
  const learned = { ...found(), evidence: [cloudflare('no-such-name'), google('no-such-name')] }
  assert.equal(describeCheck([learned]), 'Only the registry knew the owner of 1.')
  assert.equal(describeCheck([]), '')
})

test('unsure rows say what DNS said', () => {
  const unsure = (overrides: Partial<DomainResult>) =>
    makeResult({ status: INDETERMINATE, unsureReason: 'cannot-tell', ...overrides })

  assert.equal(
    describeResult(unsure({ unsureReason: 'no-answer', evidence: [cloudflare('no-such-name'), google('no-answer')] })),
    'Google did not answer, so tiptil cannot decide.',
  )
  assert.match(describeResult(unsure({ wildcardDetected: true })), /names that nobody registered \(a wildcard\)/)
  assert.match(
    describeResult(unsure({ evidence: [cloudflare('server-failure'), google('server-failure')] })),
    /DNS servers give an error/,
  )
  assert.equal(
    describeResult(unsure({ evidence: [cloudflare('no-such-name'), google('exists')] })),
    'The DNS services gave different answers.',
  )
  assert.equal(describeResult(unsure({ evidence: [] })), 'The DNS answers do not show if this domain is free.')
  assert.match(describeResult(unsure({ rdapVerification: rdap('error') })), /^The registry did not answer\./)
})

test('the unsure cause comes from the check, and a failed check can be run again', () => {
  assert.equal(getUnsureCause(makeResult({ status: INDETERMINATE, unsureReason: 'no-answer' })), 'no-answer')
  assert.equal(getUnsureCause(makeResult({ status: INDETERMINATE, unsureReason: 'cannot-tell' })), 'cannot-tell')
  assert.equal(getUnsureCause(makeResult({ status: ERROR })), 'no-answer')

  const noAnswer = makeResult({ status: INDETERMINATE, unsureReason: 'no-answer' })
  assert.match(getResultMeaning(noAnswer), /Check it again/)
  const cannotTell = makeResult({ status: INDETERMINATE, unsureReason: 'cannot-tell' })
  assert.match(getResultMeaning(cannotTell), /^DNS cannot tell/)
})

test('expiring names explain their phase, show the date and promise nothing', () => {
  const redemption = found({ phase: 'redemption', expiresAt: '2026-12-03T10:00:00Z' })
  assert.match(describeResult(redemption), /only the old owner can get it back/)
  assert.match(getResultMeaning(redemption), /not about to become free/)
  assert.match(getResultMeaning(redemption), /tiptil cannot tell if or when/)
  assert.equal(
    fact(redemption, 'Registration end date')!.detail,
    '3 December 2026. This is not the day it becomes free.',
  )
  assert.equal(
    fact(found({ expiresAt: '2027-12-03T10:00:00Z' }), 'Registration end date')!.detail,
    '3 December 2027',
    'a name that is simply registered needs no such remark',
  )

  const pending = found({ phase: 'pending-delete', expiresAt: 'soon', domainStatuses: ['pending delete'] })
  assert.match(describeResult(pending), /can no longer get it back.*within days/)
  assert.match(getResultMeaning(pending), /can no longer get it back.*anyone can register it/)
  assert.match(getResultMeaning(pending), /tiptil cannot tell the exact time/)
  assert.equal(fact(pending, 'Registration end date'), undefined, 'an unreadable date is left out')
  assert.equal(fact(pending, 'Status at the registry')!.detail, 'pending delete')
})

test('a name that only the registry knows does not claim to be set up in DNS', () => {
  assert.equal(describeResult(found()), 'The registry confirms that it is registered.')
  assert.match(getResultMeaning(found()), /DNS did not show this/)
  assert.equal(fact(found(), 'Parking'), undefined)
  assert.equal(getResultAction(found()).label, 'owner info at Domainr')

  const onHold = found({ phase: 'on-hold' })
  assert.match(describeResult(onHold), /switched off in DNS/)
  assert.match(getResultMeaning(onHold), /it is not free/)
})

test('a reserved name says that nobody has it and nobody can buy it', () => {
  assert.match(describeResult(reserved), /has no record of it, but does not sell it/)
  assert.equal(fact(reserved, 'Text from the registry')!.detail, 'This name is reserved by the registry.')
  assert.equal(fact(reserved, 'Registry (RDAP)')!.detail, 'No record, but not for sale')
  assert.notEqual(getResultAction(reserved).label, 'register')
})

test('a for-sale notice is linked only when its address is safe', () => {
  const forSale = (url?: string) => taken({ forSale: { url, price: 'EUR 900', text: 'Call me' } })

  const web = getResultAction(forSale('https://example.com/offer'))
  assert.equal(web.href, 'https://example.com/offer')
  assert.equal(web.rel, 'noopener noreferrer nofollow')
  assert.equal(web.opens, 'Opens example.com in a new tab.')

  const mail = getResultAction(forSale('mailto:me@example.com'))
  assert.deepEqual([mail.label, mail.newTab, mail.rel], ['write to owner', false, 'noopener noreferrer nofollow'])
  assert.equal(getResultAction(forSale('tel:+40123')).label, 'call owner')

  const unsafe = [
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,hi',
    'blob:x',
    '//x',
    '',
  ]
  for (const url of unsafe) {
    assert.equal(getForSaleOffer(forSale(url))!.url, undefined, url)
    assert.equal(getResultAction(forSale(url)).href, 'https://domainr.com/lumen.store', url)
    assert.equal(fact(forSale(url), 'Link from the owner'), undefined)
  }
})

test("the owner's price and text are cut to size and kept out of tiptil's own sentences", () => {
  const result = taken({ forSale: { price: '9'.repeat(100), text: 'buy '.repeat(200) } })
  const offer = getForSaleOffer(result)!
  assert.ok(offer.price!.length <= 41)
  assert.ok(offer.text!.length <= 201)
  assert.equal(describeResult(result), 'The owner says that it is for sale.')
  assert.equal(fact(result, 'Price, from the owner')!.detail, offer.price)
  assert.equal(getForSaleOffer(taken()), null)
})

test('every link names the site it opens, and says who sees the domain then', () => {
  const free = getResultAction(makeResult())
  assert.deepEqual([free.label, free.rel], ['register at Namecheap', 'noopener noreferrer'])
  assert.equal(free.opens, 'Opens namecheap.com in a new tab. Namecheap then sees this domain.')
  // Namecheap does not sell it.
  assert.equal(getRegisterAction('lumen.com.br').label, 'find a registrar at Domainr')

  assert.equal(getResultAction(taken()).label, 'visit the site')
  assert.equal(getResultAction(taken()).opens, 'Opens lumen.store in a new tab.')
  const undelegated = taken({ evidence: [cloudflare('not-delegated'), google('exists')] })
  assert.equal(getResultAction(undelegated).label, 'owner info at Domainr', 'a name without nameservers has no site')
  const parked = getResultAction(taken({ isParkedByNs: true }))
  assert.equal(parked.href, 'https://domainr.com/lumen.store')
  assert.equal(getResultAction(makeResult({ status: INDETERMINATE })).label, 'look it up at Domainr')
})

test('endings sort in curated order and split on multi-label suffixes', () => {
  assert.deepEqual(['.xyz', '.io', '.com', '.de'].sort(compareTlds), ['.com', '.io', '.xyz', '.de'])
  assert.deepEqual(splitDomain('lumen.co.uk'), { label: 'lumen', tld: '.co.uk' })
})

test('"What DNS said" lists only the services that were asked, one answer each', () => {
  assert.equal(summarizeEvidence(makeResult()), 'Cloudflare: no such domain · Google: no such domain')
  assert.equal(summarizeEvidence(taken()), 'Cloudflare: found its nameservers')
  assert.equal(
    summarizeEvidence(makeResult({ evidence: [cloudflare('no-answer'), google('no-answer'), google('exists')] })),
    'Cloudflare: no answer · Google: no answer, then found the name',
  )
  assert.equal(
    summarizeEvidence(makeResult({ evidence: [cloudflare('exists'), google('exists')] })),
    'Cloudflare: answered, but showed no nameservers · Google: found the name',
    "an odd NS answer is not the registry's word",
  )
  assert.equal(fact(makeResult(), 'What DNS said')!.emphasis, undefined)
  assert.equal(fact(makeResult({ evidence: [cloudflare('no-answer')] }), 'What DNS said')!.emphasis, 'warn')
  assert.equal(fact(makeResult({ evidence: undefined }), 'What DNS said'), undefined)
})

test('facts only show what applies', () => {
  assert.equal(fact(makeResult(), 'Parking'), undefined)
  assert.equal(fact(makeResult(), 'Wildcard DNS'), undefined)
  assert.equal(fact(makeResult({ wildcardDetected: false }), 'Wildcard DNS')!.detail, 'None')
  assert.equal(fact(taken(), 'Parking')!.detail, 'Not found')
  assert.equal(fact(makeResult(), 'Signed answer (DNSSEC)'), undefined, 'unknown is not "No"')
  assert.equal(fact(makeResult({ dnssecValidated: false }), 'Signed answer (DNSSEC)')!.detail, 'No')
  assert.match(fact(taken(), 'Registry (RDAP)')!.detail, /^Not asked\. DNS already shows/)
  assert.equal(fact(makeResult({ status: INDETERMINATE }), 'Registry (RDAP)')!.detail, 'Not asked yet')
})

test('saved rows from an older version are read safely', () => {
  const saved = readSavedDomains([
    { domain: 'lumen.io', tone: 'free', href: 'https://www.namecheap.com/?domain=lumen.io', savedAt: 5 },
    { domain: 'lumen.tv', tone: 'premium', href: 'https://dan.com/buy-domain/lumen.tv', savedAt: 5, checkedAt: 9 },
    { domain: 'lumen.cc', tone: 'free', savedAt: 'yesterday' },
    { domain: 42 },
    null,
  ])
  assert.deepEqual(saved, [
    // How old the answer is was not stored then, but it is at least this old.
    { domain: 'lumen.io', tone: 'free', savedAt: 5, checkedAt: 5 },
    { domain: 'lumen.tv', tone: 'unclear', savedAt: 5, checkedAt: 9 },
    { domain: 'lumen.cc', tone: 'free', savedAt: 0, checkedAt: 0 },
  ])
  assert.deepEqual(readSavedDomains({ not: 'a list' }), [])
})

test('the age of an answer is said in words', () => {
  const minute = 60_000
  const age = (minutes: number) => describeAge(0, minutes * minute)
  assert.deepEqual([age(0), age(1), age(5), age(90)], ['just now', 'just now', '5 minutes ago', '1 hour ago'])
  assert.deepEqual([age(24 * 60), age(3 * 24 * 60)], ['yesterday', '3 days ago'])
})

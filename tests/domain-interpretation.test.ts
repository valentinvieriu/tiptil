import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { cleanUrl, decodeTxtData, parseForSaleNotice } from '~/composables/domain/analysis/forSale'
import {
  decideStatus,
  isRegistryNodata,
  readAnswer,
  toEvidence,
  type NameAnswer,
  type NameFacts,
} from '~/composables/domain/analysis/interpretation'
import { isParkingNameserver } from '~/composables/domain/analysis/parking'
import {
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
  DomainAvailabilityStatus,
  ErrorCategory,
  type DnsEvidence,
  type DnsOutcome,
  type ProviderQueryResult,
} from '~/composables/domain/types'
import type { DnsResponse } from '~/utils/DohResolver'

const { AVAILABLE, REGISTERED, INDETERMINATE } = DomainAvailabilityStatus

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

const record = (name: string, type: number, data: string) => ({ name, type, TTL: 300, data })
const soa = (zone: string) => [record(zone, DNS_RECORD_TYPE_SOA, `ns.${zone} admin.${zone} 1 7200 3600 1209600 3600`)]

const fulfilled = (value: DnsResponse, provider = 'Cloudflare'): ProviderQueryResult => ({
  status: 'fulfilled',
  provider,
  queryType: DNS_RECORD_TYPE_NS,
  value,
})

const outcomeOf = (value: DnsResponse, recordType: DnsEvidence['recordType'] = 'NS', domain = 'name.test') =>
  readAnswer(fulfilled(value), recordType, domain, domain.slice(domain.indexOf('.') + 1)).outcome

// 'CF NS delegated' style shorthand keeps the rule tables readable.
const PROVIDER_NAMES: Record<string, string> = { CF: 'Cloudflare', GG: 'Google' }
const answers = (...lines: string[]): NameAnswer[] =>
  lines.map(line => {
    const [provider = '', recordType, outcome, signed] = line.split(' ')
    return {
      provider: PROVIDER_NAMES[provider] ?? provider,
      recordType: recordType as DnsEvidence['recordType'],
      outcome: outcome as DnsOutcome,
      signed: signed === 'signed',
    }
  })

const decide = (lines: string[], facts: Partial<NameFacts> = {}) => {
  const verdict = decideStatus({ domain: 'name.test', answers: answers(...lines), ...facts })
  return verdict.unsureReason ? `${verdict.status}: ${verdict.unsureReason}` : verdict.status
}

test('NS answers are read by owner name, not by the mere presence of records', () => {
  const ns = (name: string) =>
    baseResponse(DNS_STATUS_NOERROR, { Answer: [record(name, DNS_RECORD_TYPE_NS, 'ns1.example.net.')] })

  assert.equal(outcomeOf(ns('name.test.')), 'delegated')
  assert.equal(outcomeOf(ns('NAME.test')), 'delegated')
  assert.equal(outcomeOf(ns('test.')), 'exists')

  // A wildcard CNAME leads to the NS records of someone else's zone.
  const viaCname = baseResponse(DNS_STATUS_NOERROR, {
    Answer: [
      record('name.test.', DNS_RECORD_TYPE_CNAME, 'target.example.'),
      record('target.example.', DNS_RECORD_TYPE_NS, 'ns1.example.net.'),
    ],
  })
  assert.equal(outcomeOf(viaCname), 'exists')
})

test('an empty NS answer is "not delegated" only when it comes from the registry zone', () => {
  const nodata = (zone: string) => baseResponse(DNS_STATUS_NOERROR, { Authority: soa(zone) })

  assert.equal(outcomeOf(nodata('test.')), 'not-delegated')
  assert.equal(outcomeOf(nodata('name.test.')), 'exists')
  assert.equal(outcomeOf(nodata('other.')), 'exists')
  assert.equal(outcomeOf(nodata('.')), 'exists')
  assert.equal(outcomeOf(baseResponse(DNS_STATUS_NOERROR)), 'exists')

  // Some suffixes have no zone of their own: .co.zm answers as zm.
  assert.equal(isRegistryNodata(nodata('zm.'), 'co.zm'), true)
  assert.equal(isRegistryNodata(nodata('o.zm.'), 'co.zm'), false)
  assert.equal(isRegistryNodata(baseResponse(DNS_STATUS_NXDOMAIN, { Authority: soa('test.') }), 'test'), false)
})

test('DS answers and DNS error codes are read as facts', () => {
  const ds = baseResponse(DNS_STATUS_NOERROR, { Answer: [record('name.test.', DNS_RECORD_TYPE_DS, '1 13 2 ab')] })

  assert.equal(outcomeOf(ds, 'DS'), 'exists')
  assert.equal(outcomeOf(baseResponse(DNS_STATUS_NOERROR, { Authority: soa('test.') }), 'DS'), 'not-delegated')
  assert.equal(outcomeOf(baseResponse(DNS_STATUS_NXDOMAIN)), 'no-such-name')
  assert.equal(outcomeOf(baseResponse(DNS_STATUS_SERVFAIL)), 'server-failure')
  assert.equal(outcomeOf(baseResponse(DNS_STATUS_REFUSED)), 'other-error')
})

test('the detail carries the resolver comment, as one string or a list, or the fetch error', () => {
  const detail = (Comment?: string | string[]) =>
    readAnswer(fulfilled(baseResponse(DNS_STATUS_SERVFAIL, { Comment })), 'NS', 'name.test', 'test').detail

  assert.equal(detail('Response from 192.0.2.1.'), 'Response from 192.0.2.1.')
  assert.equal(detail(['EDE(10): one', 'EDE(22): two']), 'EDE(10): one EDE(22): two')
  assert.equal(detail(), undefined)

  const failed = readAnswer(
    {
      status: 'rejected',
      provider: 'Google',
      queryType: DNS_RECORD_TYPE_NS,
      reason: new Error('timed out'),
      errorCategory: ErrorCategory.TIMEOUT,
      errorMessage: 'DNS request timed out',
    },
    'NS',
    'name.test',
    'test',
  )
  assert.deepEqual(failed, {
    provider: 'Google',
    recordType: 'NS',
    outcome: 'no-answer',
    signed: false,
    detail: 'DNS request timed out',
  })
})

test('proof that a name exists beats "no such name", in any order', () => {
  const nx = ['CF NS no-such-name', 'GG DS no-such-name']
  const proofs = ['CF NS delegated', 'GG NS delegated', 'CF DS exists', 'GG DS exists']

  proofs.forEach(proof => {
    ;[true, false, undefined].forEach(wildcard => {
      assert.equal(decide([proof], { wildcard }), REGISTERED)
      assert.equal(decide([proof, ...nx], { wildcard }), REGISTERED)
      assert.equal(decide([...nx, proof], { wildcard }), REGISTERED)
      assert.equal(decide([...nx, proof], { wildcard, thirdLevelOnlyZone: 'com.test' }), REGISTERED)
    })
  })
})

test('available needs two different resolvers that say "no such name"', () => {
  assert.equal(decide(['CF NS no-such-name', 'GG DS no-such-name']), AVAILABLE)
  assert.equal(decide(['GG NS no-such-name', 'CF DS no-such-name']), AVAILABLE)
  assert.equal(decide(['CF NS server-failure', 'GG DS no-such-name', 'CF DS no-such-name']), AVAILABLE)

  assert.equal(decide([]), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-such-name']), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-such-name', 'CF DS no-such-name']), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-such-name', 'GG DS server-failure']), `${INDETERMINATE}: cannot-tell`)
  // An empty or odd answer hints that the name exists, so it blocks the agreement.
  ;['CF DS not-delegated', 'CF NS exists'].forEach(hint => {
    assert.equal(decide([hint, 'GG DS no-such-name', 'CF DS no-such-name']), `${INDETERMINATE}: cannot-tell`)
  })
})

test('a missing answer is told apart from answers that do not decide', () => {
  assert.equal(decide(['CF NS no-such-name', 'GG DS no-answer']), `${INDETERMINATE}: no-answer`)
  assert.equal(decide(['CF NS no-answer', 'GG NS no-answer']), `${INDETERMINATE}: no-answer`)
  assert.equal(decide(['CF NS not-delegated'], { testFailed: true }), `${INDETERMINATE}: no-answer`)
  // The resolver works, because it answers DS. The name's own nameservers are
  // silent, and asking again does not change that.
  ;[
    ['CF NS no-answer', 'GG NS no-such-name', 'CF DS server-failure'],
    ['CF NS no-answer', 'GG NS no-answer', 'CF DS not-delegated'],
    ['CF NS server-failure', 'GG DS not-delegated', 'GG NS no-answer'],
  ].forEach(lines => assert.equal(decide(lines, { wildcard: true }), `${INDETERMINATE}: cannot-tell`))
  assert.equal(
    decide(['CF NS no-answer', 'GG NS no-answer', 'CF DS no-such-name', 'GG DS no-answer']),
    `${INDETERMINATE}: no-answer`,
  )
})

test('an empty answer proves existence only on an ending known not to be a wildcard', () => {
  assert.equal(decide(['CF NS not-delegated'], { wildcard: false }), REGISTERED)
  assert.equal(decide(['CF NS no-such-name', 'GG DS not-delegated'], { wildcard: false }), REGISTERED)
  assert.equal(decide(['CF NS server-failure', 'GG DS not-delegated'], { wildcard: false }), REGISTERED)
  ;[true, undefined].forEach(wildcard => {
    assert.equal(decide(['CF NS not-delegated'], { wildcard }), `${INDETERMINATE}: cannot-tell`)
    assert.equal(decide(['CF NS no-such-name', 'GG DS not-delegated'], { wildcard }), `${INDETERMINATE}: cannot-tell`)
    assert.equal(decide(['CF NS server-failure', 'GG DS not-delegated'], { wildcard }), `${INDETERMINATE}: cannot-tell`)
  })
})

test('a wildcard ending needs two undelegated answers and the address of a random name', () => {
  const both = ['CF NS not-delegated', 'GG NS not-delegated']
  const same = { wildcard: true, sharesWildcardAddress: true }

  assert.equal(decide(both, same), AVAILABLE)
  assert.equal(decide(both, { ...same, sharesWildcardAddress: false }), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(both, { ...same, sharesWildcardAddress: undefined }), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS not-delegated'], same), `${INDETERMINATE}: cannot-tell`)
  // DS cannot show a delegation on such an ending, so it is no second opinion.
  assert.equal(decide(['CF NS not-delegated', 'GG DS not-delegated'], same), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS not-delegated', 'GG NS no-such-name'], same), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS server-failure', ...both], same), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-answer', ...both], same), AVAILABLE)
})

test('a name the registry does not sell is never available', () => {
  const zone = { thirdLevelOnlyZone: 'com.test' }
  assert.equal(decide(['CF NS no-such-name'], zone), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-such-name', 'GG DS no-such-name'], zone), `${INDETERMINATE}: cannot-tell`)
  assert.equal(decide(['CF NS no-answer', 'GG NS no-answer'], zone), `${INDETERMINATE}: no-answer`)
  assert.match(
    decideStatus({ domain: 'name.br', answers: answers('CF NS no-such-name'), thirdLevelOnlyZone: 'com.br' }).reason,
    /only sells third-level names such as com\.br/,
  )
})

test('DNSSEC counts only when every deciding answer was signed', () => {
  const signed = (...lines: string[]) =>
    decideStatus({ domain: 'name.test', answers: answers(...lines) }).dnssecValidated

  assert.equal(signed('CF NS no-such-name signed', 'GG DS no-such-name signed'), true)
  assert.equal(signed('CF NS no-such-name signed', 'GG DS no-such-name'), false)
  assert.equal(signed('CF NS delegated signed'), true)
  assert.equal(signed('CF NS no-such-name signed', 'GG DS exists'), false)
  assert.equal(signed('CF NS no-such-name', 'GG DS exists signed'), true)
  assert.equal(signed('CF NS no-such-name signed'), false)
})

test('evidence says "exists" for an empty DS answer once the wildcard test cleared it', () => {
  const facts = answers('CF NS server-failure', 'GG DS not-delegated')
  const outcomes = (wildcard?: boolean) => toEvidence(facts, wildcard).map(entry => entry.outcome)

  assert.deepEqual(outcomes(false), ['server-failure', 'exists'])
  assert.deepEqual(outcomes(true), ['server-failure', 'not-delegated'])
  assert.deepEqual(outcomes(undefined), ['server-failure', 'not-delegated'])
  assert.equal('signed' in toEvidence(facts, false)[0]!, false)
})

test('parking nameservers match by suffix and skip general-purpose registrar DNS', () => {
  assert.equal(isParkingNameserver('ns1.bodis.com.'), true)
  assert.equal(isParkingNameserver('NS2.SEDOPARKING.COM'), true)
  assert.equal(isParkingNameserver('dns1.failed-whois-verification.namecheap.com'), true)
  assert.equal(isParkingNameserver('dns1.registrar-servers.com'), false)
  assert.equal(isParkingNameserver('ns1.wordpress.com'), false)
  assert.equal(isParkingNameserver('notbodis.com'), false)
})

const saleAnswer = (values: string[], owner = '_for-sale.name.test.') =>
  baseResponse(DNS_STATUS_NOERROR, { Answer: values.map(data => record(owner, DNS_RECORD_TYPE_TXT, data)) })
const readSale = (...values: string[]) => parseForSaleNotice(saleAnswer(values), 'name.test')

test('reads every part of a for-sale notice, whichever way the resolver quotes it', () => {
  const expected = { url: 'https://example.com/foo%20bar', text: 'Call for info.', price: 'EUR 999' }
  const plain = [
    'v=FORSALE1;fval=EUR999',
    'v=FORSALE1;furi=https://example.com/foo%20bar',
    'v=FORSALE1;ftxt=Call for info.',
    'v=FORSALE1;fcod=EXCO-S2lscm95IHdhcyBoZXJl',
    'I am for sale',
  ]
  assert.deepEqual(readSale(...plain), expected)
  assert.deepEqual(readSale(...plain.map(value => `"${value}"`)), expected)
  // The order of records changes with every query and must not change the result.
  assert.deepEqual(readSale(...plain.toReversed()), expected)
})

test('decodes the quoted TXT form: escaped bytes, escaped quotes, split strings', () => {
  assert.equal(decodeTxtData('"a \\"b\\" \\\\ \\226\\156\\168 c"'), 'a "b" \\ ✨ c')
  assert.equal(decodeTxtData('"one" "two"'), 'onetwo')
  assert.equal(decodeTxtData('"ünï ✨"'), 'ünï ✨')
  assert.equal(decodeTxtData('plain "text"'), 'plain "text"')
})

test('a record without readable content still says that the name is for sale', () => {
  assert.deepEqual(readSale('v=FORSALE1;'), {})
  assert.deepEqual(readSale('v=FORSALE1;fcod='), {})
  assert.deepEqual(readSale('v=FORSALE1;foo=bar'), {})
  assert.deepEqual(readSale('v=FORSALE1;furi=javascript:alert(1)'), {})
})

test('TXT records that are not a for-sale record are ignored', () => {
  assert.equal(readSale('v=spf1 -all'), undefined)
  assert.equal(readSale('This domain is for sale'), undefined)
  assert.equal(readSale('v=forsale1;ftxt=wrong case'), undefined)
  assert.equal(readSale(' v=FORSALE1;ftxt=not at the start'), undefined)
  assert.equal(readSale(), undefined)
  // A wildcard CNAME leads to a record about another name.
  assert.equal(parseForSaleNotice(saleAnswer(['v=FORSALE1;'], '_for-sale.other.test.'), 'name.test'), undefined)
  assert.equal(
    parseForSaleNotice({ ...saleAnswer(['v=FORSALE1;']), Status: DNS_STATUS_NXDOMAIN }, 'name.test'),
    undefined,
  )
})

test('one record holds one tag: later tags are part of its value', () => {
  assert.deepEqual(readSale('v=FORSALE1;ftxt=a;furi=https://example.com/'), { text: 'a;furi=https://example.com/' })
  assert.deepEqual(readSale('v=FORSALE1; ftxt=space after the version'), { text: 'space after the version' })
})

test('for-sale text loses control and direction characters and has a maximum length', () => {
  assert.deepEqual(readSale('v=FORSALE1;ftxt=a\u0000b\tc\u202Egnp.exe\u200B\u2028d'), { text: 'a b cgnp.exe d' })
  assert.deepEqual(readSale('v=FORSALE1;ftxt=\u202E\u200B'), {})

  const long = readSale(`v=FORSALE1;ftxt=${'✨𝕋'.repeat(200)}`)!.text!
  assert.equal(Array.from(long).length, 200)
  assert.ok(long.endsWith('…'))
  assert.ok(long.isWellFormed())
  // Markup stays text; the page must show it as text.
  assert.deepEqual(readSale('v=FORSALE1;ftxt=<img src=x>'), { text: '<img src=x>' })
})

test('for-sale links accept only web, mail and phone addresses', () => {
  assert.equal(cleanUrl('https://example.com/buy?name=x'), 'https://example.com/buy?name=x')
  assert.equal(cleanUrl('http://example.com'), 'http://example.com/')
  assert.equal(cleanUrl('HTTPS://EXAMPLE.com/A'), 'https://example.com/A')
  assert.equal(cleanUrl('mailto:owner@example.com'), 'mailto:owner@example.com')
  assert.equal(cleanUrl('tel:+1-201-555-0123'), 'tel:+1-201-555-0123')
  // A lookalike host shows its real, encoded form.
  assert.equal(cleanUrl('https://p\u0430ypal.com/'), 'https://xn--pypal-4ve.com/')
  ;[
    'javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'ftp://example.com/',
    '//example.com/',
    'example.com',
    'https://bank.example@evil.example/',
    'https://user:pass@example.com/',
    'https://localhost/',
    'http://192.168.1.1/reboot',
    'http://3232235777/',
    'http://[::1]/',
    'https://example.com/a b',
    'https://example.com/\u202Egnp',
    `https://example.com/${'a'.repeat(400)}`,
    'mailto:',
    'tel:*#06#',
    '',
  ].forEach(value => assert.equal(cleanUrl(value), undefined, value))
})

test('for-sale prices need a currency code and an amount', () => {
  assert.deepEqual(readSale('v=FORSALE1;fval=BTC0.000010'), { price: 'BTC 0.000010' })
  ;['999', 'eur999', 'EUR', 'EUR9,99', 'EUR999 or best offer', 'EUR1.', `EUR${'9'.repeat(40)}`].forEach(value =>
    assert.deepEqual(readSale(`v=FORSALE1;fval=${value}`), {}, value),
  )
})

test('an https link wins over other links, whatever the order', () => {
  const links = ['tel:+12015550123', 'http://a.example.com/', 'https://z.example.com/', 'mailto:a@example.com']
  const records = links.map(link => `v=FORSALE1;furi=${link}`)
  assert.deepEqual(readSale(...records), { url: 'https://z.example.com/' })
  assert.deepEqual(readSale(...records.toReversed()), { url: 'https://z.example.com/' })
})

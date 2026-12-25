import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { getSoldEnding, getThirdLevelOnlyZone, resolveTld } from '~/composables/domain/tld'
import { DomainAvailabilityStatus } from '~/composables/domain/types'
import { generateLink } from '~/composables/domain/utils'
import { THIRD_LEVEL_ONLY_TLDS } from '~/config/appConfig'
import { parseDomainInput, readStoredEndings, splitList, toKnownEnding } from '~/utils/domainInput'
import { ALL_TLDS, compareTlds, getTldGroupKey, splitDomain } from '~/utils/resultPresentation'
import { countryTLDs, customTLDs, namecheapTLDs, popularTLDs } from '~/utils/tlds'

const pairs = Object.entries(THIRD_LEVEL_ONLY_TLDS)

test('the list offers 159 endings, 121 of them country endings, without repeats', () => {
  assert.equal(ALL_TLDS.length, 159)
  assert.equal(popularTLDs.length + countryTLDs.length + customTLDs.length, 159)
  assert.equal(countryTLDs.length, 121)
  assert.equal(new Set(countryTLDs).size, 121)
})

test('every ending that is not sold is offered as the one that is', () => {
  assert.equal(pairs.length, 13)
  for (const [tld, zone] of pairs) {
    assert.ok(!ALL_TLDS.includes(`.${tld}`), `.${tld} cannot be bought`)
    assert.ok(countryTLDs.includes(`.${zone}`), `.${zone} is offered`)
    assert.equal(getSoldEnding(`.${tld}`), `.${zone}`)
    assert.equal(getSoldEnding(`.${zone}`), `.${zone}`, 'mapping twice changes nothing')
    assert.equal(toKnownEnding(tld), `.${zone}`)
    assert.equal(getThirdLevelOnlyZone(`lumen.${tld}`), zone)
    assert.equal(getThirdLevelOnlyZone(`lumen.${zone}`), null)
  }
})

test('registries that sell direct names keep their short ending', () => {
  for (const ending of ['.bd', '.eg', '.uk', '.nz', '.com']) {
    assert.equal(getSoldEnding(ending), ending)
    assert.ok(ALL_TLDS.includes(ending))
  }
})

test('two-label endings resolve, split, group and sort like any other', () => {
  for (const [, zone] of pairs) {
    const domain = `lumen.${zone}`
    assert.equal(resolveTld(domain), zone)
    assert.deepEqual(splitDomain(domain), { label: 'lumen', tld: `.${zone}` })
    assert.equal(getTldGroupKey(`.${zone}`), 'country')
  }
  assert.deepEqual(['.co.za', '.com.br', '.de', '.com'].sort(compareTlds), ['.com', '.de', '.com.br', '.co.za'])
})

test('typed and pasted names find the ending that is sold', () => {
  const cases: Array<[string, string, string]> = [
    ['lumen.br', 'lumen', '.com.br'],
    ['lumen.com.br', 'lumen', '.com.br'],
    ['www.lumen.com.br', 'lumen', '.com.br'],
    ['https://lumen.co.za/x', 'lumen', '.co.za'],
    ['HTTPS://WWW.Lumen.ZA:8080/x?y=1', 'lumen', '.co.za'],
    ['lumen.com.br.', 'lumen', '.com.br'],
    ['lumen.ai', 'lumen', '.ai'],
    ['lumen.eg', 'lumen', '.eg'],
    ['lumen', 'lumen', ''],
  ]
  for (const [raw, label, suffix] of cases) {
    const parsed = parseDomainInput(raw)
    assert.deepEqual([parsed.label, parsed.suffix], [label, suffix], raw)
  }
})

test('what stands before the name is not the name', () => {
  const cases: Array<[string, string, string]> = [
    // Both spellings are sold, so each keeps its own.
    ['lumen.co.uk', 'lumen', '.co.uk'],
    ['lumen.uk', 'lumen', '.uk'],
    ['https://shop.lumen.co.uk/cart', 'lumen', '.co.uk'],
    ['foo.lumen.com', 'lumen', '.com'],
    ['a.b.lumen.io', 'lumen', '.io'],
    ['mail.web.de', 'web', '.de'],
    ['api.lumen.br', 'lumen', '.com.br'],
    // tiptil does not check these endings, but it knows where the name stands.
    ['lumen.co.jp', 'lumen', '.co.jp'],
    ['www.shop.lumen.org.uk', 'lumen', '.org.uk'],
    ['lumen.me.uk', 'lumen', '.me.uk'],
    // A name can be a word that some endings use.
    ['com.de', 'com', '.de'],
    ['co.uk', 'co', '.uk'],
  ]
  for (const [raw, label, suffix] of cases) {
    const parsed = parseDomainInput(raw)
    assert.deepEqual([parsed.label, parsed.suffix], [label, suffix], raw)
  }
})

test('a list is words with commas, semicolons or line breaks between them', () => {
  assert.deepEqual(splitList('lumen, pebble,tide'), ['lumen', 'pebble', 'tide'])
  assert.deepEqual(splitList('lumen.io\npebble\r\n\ntide;'), ['lumen.io', 'pebble', 'tide'])
  assert.equal(splitList('lumen,'), null, 'one name is no list')
  assert.equal(splitList('lumen pebble tide'), null, 'spaces make a phrase')
  assert.equal(splitList('a backup tool, fast and quiet'), null, 'a description can have a comma')
})

test('unknown endings stay unknown', () => {
  assert.equal(parseDomainInput('lumen.net.br').suffix, '.net.br')
  assert.equal(toKnownEnding('.net.br'), undefined)
  assert.equal(toKnownEnding(''), undefined)
  // Names that every JavaScript object has must not match the mapping.
  for (const word of ['constructor', 'toString', '__proto__']) {
    assert.equal(parseDomainInput(`lumen.${word}`).suffix, `.${word.toLowerCase()}`)
    assert.equal(toKnownEnding(word), undefined)
    assert.equal(getThirdLevelOnlyZone(`lumen.${word}`), null)
  }
})

test('endings stored on the device move to the sold ones', () => {
  const read = (value: unknown) => readStoredEndings(JSON.stringify(value))
  assert.deepEqual(read(['.com', '.br', '.za']), ['.com', '.com.br', '.co.za'])
  assert.deepEqual(read(['.br', '.com.br']), ['.com.br'], 'no repeats')
  assert.deepEqual(read(['.com', '.gone', 7, null]), ['.com'])

  // Someone who had the whole old country group still has the whole group.
  const back = new Map(pairs.map(([tld, zone]) => [`.${zone}`, `.${tld}`]))
  assert.deepEqual(read(countryTLDs.map(tld => back.get(tld) ?? tld)), countryTLDs)

  for (const nothing of [null, '', 'not json', '{}', '[]', '["gone"]', '"br"']) {
    assert.equal(readStoredEndings(nothing), undefined, String(nothing))
  }
})

test('links: a shop for free names, https for taken ones, a neutral page otherwise', () => {
  const { AVAILABLE, REGISTERED, RESERVED, INDETERMINATE, ERROR } = DomainAvailabilityStatus
  const namecheap = 'https://www.namecheap.com/domains/registration/results/?domain='

  assert.equal(generateLink('lumen.pizza', AVAILABLE), `${namecheap}lumen.pizza`)
  assert.equal(generateLink('lumen.com.br', AVAILABLE), 'https://domainr.com/lumen.com.br')
  assert.equal(generateLink('lumen.jp', AVAILABLE), 'https://domainr.com/lumen.jp')
  assert.equal(generateLink('lumen.co.za', REGISTERED), 'http://lumen.co.za')
  assert.equal(generateLink('httplumen.com', REGISTERED), 'http://httplumen.com')
  for (const status of [RESERVED, INDETERMINATE, ERROR]) {
    assert.equal(generateLink('lumen.com', status), 'https://domainr.com/lumen.com')
  }
})

test('no status links to dan.com, and only the taken site itself uses http', () => {
  for (const status of Object.values(DomainAvailabilityStatus)) {
    for (const tld of ALL_TLDS) {
      const url = new URL(generateLink(`lumen${tld}`, status))
      assert.equal(url.protocol, status === DomainAvailabilityStatus.REGISTERED ? 'http:' : 'https:')
      assert.ok(!url.hostname.endsWith('dan.com'))
    }
  }
})

test('the Namecheap list has no repeats and no ending that is not sold', () => {
  assert.equal(new Set(namecheapTLDs).size, namecheapTLDs.length)
  for (const [tld] of pairs) assert.ok(!namecheapTLDs.includes(`.${tld}`))
})

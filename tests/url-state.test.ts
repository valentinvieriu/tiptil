import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { buildUrlHash, isStateHash, parseUrlRequest, readUrlParams } from '~/utils/urlState'
import { TLD_GROUPS } from '~/utils/resultPresentation'

const parse = (hash: string, search = '') => parseUrlRequest(readUrlParams(hash, search))
const popular = TLD_GROUPS.find(group => group.key === 'popular')!.tlds

test('plain anchors are not searches', () => {
  assert.equal(isStateHash('#saved'), false)
  assert.equal(isStateHash('#how-it-works'), false)
  assert.equal(isStateHash('#name=lumen'), true)
})

test('a link reads name, groups, endings, view and actions', () => {
  const request = parse('#name=Lumen&groups=popular&tlds=.de,fr+jp&search=co&filter=country&taken=1&verify=1')

  assert.equal(request.name, 'Lumen')
  assert.ok(popular.every(tld => request.tlds!.includes(tld)))
  assert.ok(['.de', '.fr', '.jp'].every(tld => request.tlds!.includes(tld)))
  assert.equal(request.tlds!.length, new Set(request.tlds).size)
  assert.equal(request.search, 'co')
  assert.equal(request.filter, 'country')
  assert.equal(request.taken, true)
  assert.equal(request.verify, true)
  assert.equal(request.run, true)
  assert.deepEqual(request.ignored, [])
})

test('aliases and repeated parameters are accepted', () => {
  const request = parse('#q=lumen&tld=com&tld=io&rdap=yes&run=0')
  assert.equal(request.name, 'lumen')
  assert.deepEqual(request.tlds, ['.com', '.io'])
  assert.equal(request.verify, true)
  assert.equal(request.run, false)
})

test('a full domain alone checks just that domain', () => {
  assert.deepEqual(parse('#name=https://www.lumen.ai/pricing').tlds, ['.ai'])
  assert.equal(parse('#name=lumen').tlds, undefined, 'no endings given keeps the visitor selection')
})

test('unknown endings, groups and filters are reported, never checked', () => {
  const request = parse('#name=lumen&tlds=com,notreal&groups=fancy&filter=weird')
  assert.deepEqual(request.tlds, ['.com'])
  assert.deepEqual(request.ignored, ['group “fancy”', '.notreal', 'filter “weird”'])

  const onlyUnknown = parse('#name=lumen.notreal')
  assert.deepEqual(onlyUnknown.tlds, [], 'an unknown ending must not fall back to other endings')
  assert.deepEqual(onlyUnknown.ignored, ['.notreal'])
})

test('the fragment wins over the query string', () => {
  const request = parse('#name=fromhash', '?name=fromquery&tlds=com')
  assert.equal(request.name, 'fromhash')
  assert.deepEqual(request.tlds, ['.com'])
})

test('a written link reads back to the same search', () => {
  const view = {
    label: 'lumen',
    tlds: [...popular, '.de', '.fr'],
    search: 'a b',
    filter: 'popular' as const,
    taken: true,
  }
  const hash = buildUrlHash(view)

  assert.match(hash, /^#name=lumen&groups=popular&tlds=de,fr&/)
  const request = parse(hash)
  assert.equal(request.name, 'lumen')
  assert.deepEqual([...request.tlds!].sort(), [...view.tlds].sort())
  assert.equal(request.search, 'a b')
  assert.equal(request.filter, 'popular')
  assert.equal(request.taken, true)
  assert.equal(request.verify, false, 'one-off actions are never written back')
})

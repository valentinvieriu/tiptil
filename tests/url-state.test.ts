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

test('a link reads name, groups, endings and actions', () => {
  // The last three set up a list that older versions had. Such links still work.
  const request = parse('#name=Lumen&groups=popular&tlds=.de,fr+jp&verify=1&search=co&filter=country&taken=1')

  assert.equal(request.name, 'Lumen')
  assert.ok(popular.every(tld => request.tlds!.includes(tld)))
  assert.ok(['.de', '.fr', '.jp'].every(tld => request.tlds!.includes(tld)))
  assert.equal(request.tlds!.length, new Set(request.tlds).size)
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

test('old links with an ending that is not sold check the one that is', () => {
  assert.deepEqual(parse('#name=lumen&tlds=br').tlds, ['.com.br'])
  assert.deepEqual(parse('#name=lumen&tlds=.ZA,de').tlds, ['.de', '.co.za'])
  assert.deepEqual(parse('#name=lumen&tlds=br,com.br').tlds, ['.com.br'], 'both spellings are one ending')
  assert.deepEqual(parse('#name=lumen&tlds=br').ignored, [])
  assert.deepEqual(parse('#name=lumen.br').tlds, ['.com.br'])
  assert.deepEqual(parse('#name=https://www.lumen.com.br/x').tlds, ['.com.br'])
})

test('two-label endings survive a written link', () => {
  const hash = buildUrlHash({ names: ['lumen'], tlds: ['.co.za', '.com.br', '.com'] })
  assert.equal(hash, '#name=lumen&tlds=com,com.br,co.za')
  assert.deepEqual(parse(hash).tlds, ['.com', '.com.br', '.co.za'])
})

test('the full country group is written as a group', () => {
  const country = TLD_GROUPS.find(group => group.key === 'country')!.tlds
  const hash = buildUrlHash({ names: ['lumen'], tlds: [...country] })
  assert.equal(hash, '#name=lumen&groups=country')
  assert.deepEqual(parse(hash).tlds, country)
})

test('unknown endings and groups are reported, never checked', () => {
  const request = parse('#name=lumen&tlds=com,notreal&groups=fancy')
  assert.deepEqual(request.tlds, ['.com'])
  assert.deepEqual(request.ignored, ['group “fancy”', '.notreal'])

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
  const tlds = [...popular, '.de', '.fr']
  const hash = buildUrlHash({ names: ['lumen'], tlds })
  assert.equal(hash, '#name=lumen&groups=popular&tlds=de,fr')

  const request = parse(hash)
  assert.equal(request.name, 'lumen')
  assert.deepEqual([...request.tlds!].sort(), [...tlds].sort())
  assert.equal(request.verify, false, 'one-off actions are never written back')
})

test('several names travel in one link', () => {
  const hash = buildUrlHash({ names: ['lumen', 'pebble', 'tide'], tlds: ['.com'] })
  assert.equal(hash, '#names=lumen,pebble,tide&tlds=com')
  assert.equal(parse(hash).name, 'lumen, pebble, tide', 'the field shows them as a list')

  assert.deepEqual(parse('#names=lumen.io,pebble.com').tlds, ['.com', '.io'], 'full domains bring their endings')
  assert.equal(parse('#names=lumen.io,pebble').tlds, undefined, 'one without an ending keeps the selection')
  assert.equal(parse('#names=lumen').name, 'lumen')
})

import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import type { NamesBlock, NamingRun } from '~/composables/useNameSheet'
import { readSheet, writeSheet, type RememberedSheet } from '~/utils/sheetMemory'

const answer = (domain: string): DomainResult => ({
  domain,
  status: DomainAvailabilityStatus.AVAILABLE,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
  checkedAt: 5,
})

const thinking: NamingRun = {
  asked: 'first names',
  phase: 'thinking',
  step: '',
  thoughts: 'Quiet, so hush.',
  answer: 'I will',
  problem: '',
}
const ideas = (names: string[], run?: NamingRun): NamesBlock => ({
  id: 2,
  kind: 'ideas',
  text: 'a quiet tool',
  names: names.map(label => ({ label, why: '', group: '' })),
  run,
})
const sheet = (overrides: Partial<RememberedSheet> = {}): RememberedSheet => ({
  blocks: [{ id: 1, kind: 'name', label: 'lumen' }],
  endings: ['.com'],
  answers: [answer('lumen.com')],
  ...overrides,
})

let store: Map<string, string>
// How much the storage takes.
let room: number

beforeEach(() => {
  store = new Map()
  room = Infinity
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > room) throw new Error('QuotaExceededError')
      store.set(key, value)
    },
    removeItem: (key: string) => store.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

test('a sheet comes back as it was, and an empty one leaves nothing behind', () => {
  writeSheet(sheet())
  expect(readSheet()).toEqual(sheet())
  writeSheet(sheet({ blocks: [] }))
  expect(store.size).toBe(0)
  expect(readSheet()).toBeNull()
})

test('a request to the AI model ends with the page, and its names stay', () => {
  writeSheet(sheet({ blocks: [ideas(['hushbit'], thinking), { ...ideas([], thinking), id: 3 }] }))
  const { blocks } = readSheet()!
  expect(blocks).toHaveLength(1)
  expect(blocks[0]).toMatchObject({
    names: [{ label: 'hushbit' }],
    run: { phase: 'done', answer: '', thoughts: 'Quiet, so hush.' },
  })
})

test('when the answers do not fit, the names are kept without them', () => {
  room = JSON.stringify(sheet({ answers: [] })).length + 10
  writeSheet(sheet())
  expect(readSheet()).toEqual(sheet({ answers: [] }))
})

test('something unreadable, or no storage at all, gives an empty sheet', () => {
  writeSheet(sheet())
  const [key] = store.keys()
  for (const value of ['{', 'null', '[]', '{"blocks":[null],"endings":[],"answers":[]}', '{"blocks":[{"id":1}]}']) {
    store.set(key!, value)
    expect(readSheet(), value).toBeNull()
  }
  vi.stubGlobal('sessionStorage', undefined)
  expect(() => writeSheet(sheet())).not.toThrow()
  expect(readSheet()).toBeNull()
})

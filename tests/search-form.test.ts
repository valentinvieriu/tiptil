import { afterEach, expect, test, vi } from 'vite-plus/test'
import { nextTick, ref } from 'vue'
import { useSearchForm } from '~/composables/useSearchForm'
import { MAX_LISTED_NAMES } from '~/config/appConfig'
import { isDescription, joinWords } from '~/utils/domainInput'

const stubStorage = (initial: Record<string, string> = {}) => {
  const store = new Map(Object.entries(initial))
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
  return store
}

afterEach(() => vi.unstubAllGlobals())

test('a plain name is checked with the chosen endings', () => {
  const form = useSearchForm()
  form.name.value = 'Lumen'
  form.endings.value = ['.io', '.com']

  expect(form.canSubmit.value).toBe(true)
  expect(form.submit()).toEqual({ kind: 'name', label: 'lumen' })
  expect(form.orderedEndings.value).toEqual(['.com', '.io'])
})

test('an ending that was typed with the name joins the chosen ones', () => {
  const form = useSearchForm()
  form.endings.value = ['.com']
  form.name.value = 'https://www.lumen.co.za/about'

  expect(form.count.value).toBe(2)
  expect(form.note.value).toContain('add .co.za')
  expect(form.submit()).toEqual({ kind: 'name', label: 'lumen', domain: 'lumen.co.za' })
  expect(form.orderedEndings.value).toEqual(['.com', '.co.za'])
  expect(form.name.value).toBe('lumen')
})

test('a name that cannot be registered does not start a check, and says why', () => {
  const form = useSearchForm()
  form.name.value = '-lumen'

  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.suggestions).toEqual(['lumen'])
})

test('without an AI model, words with spaces are checked joined, and stay in the field', () => {
  const form = useSearchForm()
  form.name.value = ' My  Shop '

  expect(form.isPhrase.value).toBe(true)
  expect(form.submit()).toEqual({ kind: 'phrase', text: 'My Shop', labels: ['myshop', 'my-shop'] })
  expect(form.name.value).toBe(' My  Shop ')
})

test('words that give no name need an AI model', () => {
  const canSuggest = ref(false)
  const form = useSearchForm({ canSuggest })
  form.name.value = '静かな ツール'
  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.message).toContain('non-Latin')

  canSuggest.value = true
  expect(form.submit()).toEqual({ kind: 'phrase', text: '静かな ツール', labels: [] })
})

test('joined words: small ones are dropped, accents too, and a long text gives four at most', () => {
  expect(joinWords('a quiet backup tool for hobby developers')).toEqual([
    'quietbackup',
    'backuptool',
    'hobbydevelopers',
  ])
  expect(joinWords('café crème')).toEqual(['cafecreme', 'cafe-creme'])
  expect(joinWords('one two three four five six seven')).toHaveLength(4)
  expect(isDescription('quiet backup tool')).toBe(false)
  expect(isDescription('a quiet backup tool')).toBe(true)
})

test('names with commas between them make a list, and their endings join the chosen ones', () => {
  const form = useSearchForm()
  form.endings.value = ['.com']
  form.name.value = 'Lumen, pebble.io,\ntide, lumen'

  expect(form.labels.value).toEqual(['lumen', 'pebble', 'tide'])
  expect(form.note.value).toBe('tiptil will add .io to your endings.')
  expect(form.submit()).toEqual({ kind: 'list', labels: ['lumen', 'pebble', 'tide'] })
  expect(form.orderedEndings.value).toEqual(['.com', '.io'])
  expect(form.name.value).toBe('Lumen, pebble.io,\ntide, lumen')
})

test('a list says which names it leaves out, and needs one that can be checked', () => {
  const form = useSearchForm()
  form.endings.value = ['.com']
  form.name.value = 'lumen, -tide-, x'
  expect(form.note.value).toBe('“-tide-” and “x” cannot be a domain name, so tiptil leaves them out.')
  expect(form.submit()).toEqual({ kind: 'list', labels: ['lumen'] })

  form.name.value = 'x, y'
  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.message).toBe('None of these can be a domain name.')

  form.name.value = Array.from({ length: 40 }, (_, index) => `name${index}`).join(',')
  expect(form.labels.value).toHaveLength(MAX_LISTED_NAMES)
  expect(form.note.value).toContain(`the first ${MAX_LISTED_NAMES} names`)
})

test('a short name is only called a problem once a check was tried', () => {
  const form = useSearchForm()
  form.name.value = 'l'
  expect(form.visibleProblem.value).toBeNull()

  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.message).toBe('Use at least 2 characters.')
})

test('a shared link does not replace the endings this device remembers', async () => {
  const store = stubStorage({ 'tiptil:endings': '[".com",".io"]' })
  const form = useSearchForm()
  form.remember()
  expect(form.endings.value).toEqual(['.com', '.io'])

  form.fill({ name: 'lumen', tlds: ['.de'] })
  await nextTick()
  expect(form.endings.value).toEqual(['.de'])
  expect(store.get('tiptil:endings')).toBe('[".com",".io"]')

  form.endings.value = ['.de', '.fr']
  await nextTick()
  expect(store.get('tiptil:endings')).toBe('[".de",".fr"]')
})

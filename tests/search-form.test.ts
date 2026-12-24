import { afterEach, expect, test, vi } from 'vite-plus/test'
import { nextTick } from 'vue'
import { useSearchForm } from '~/composables/useSearchForm'
import { TLD_GROUPS } from '~/utils/resultPresentation'
import { popularTLDs } from '~/utils/tlds'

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
  expect(form.submit()).toEqual({ label: 'lumen', tlds: ['.com', '.io'] })
})

test('an ending that was typed with the name joins the chosen ones', () => {
  const form = useSearchForm()
  form.endings.value = ['.com']
  form.name.value = 'https://www.lumen.co.za/about'

  expect(form.count.value).toBe(2)
  expect(form.note.value).toContain('add .co.za')
  expect(form.submit()).toEqual({ label: 'lumen', tlds: ['.com', '.co.za'] })
  expect(form.name.value).toBe('lumen')
})

test('a name that cannot be registered does not start a check, and says why', () => {
  const form = useSearchForm()
  form.name.value = 'my shop'

  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.suggestions).toEqual(['myshop', 'my-shop'])
})

test('a short name is only called a problem once a check was tried', () => {
  const form = useSearchForm()
  form.name.value = 'l'
  expect(form.visibleProblem.value).toBeNull()

  expect(form.submit()).toBeNull()
  expect(form.visibleProblem.value?.message).toBe('Use at least 2 characters.')
})

test('a group can be chosen in full, in part, or not at all', () => {
  const form = useSearchForm()
  const country = TLD_GROUPS.find(group => group.key === 'country')!
  expect(form.groupState(country)).toBe('none')

  form.setGroup(country, true)
  expect(form.groupState(country)).toBe('all')

  form.endings.value = form.endings.value.filter(tld => tld !== '.de')
  expect(form.groupState(country)).toBe('some')

  form.setGroup(country, false)
  expect(form.endings.value).toEqual(popularTLDs)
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

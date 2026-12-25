import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createSettings } from '~/composables/useSettings'

let store: Map<string, string>

beforeEach(() => {
  store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
})

afterEach(() => vi.unstubAllGlobals())

const reopen = () => {
  const settings = createSettings()
  settings.load()
  return settings
}

test('on a new device no registry is asked and there is no assistant', () => {
  const settings = reopen()
  expect(settings.hasRegistryConsent.value).toBe(false)
  expect(settings.isAssistantReady.value).toBe(false)
})

test('the consent to registry lookups is remembered, and so is taking it back', () => {
  reopen().setRegistryConsent(true)
  expect(reopen().hasRegistryConsent.value).toBe(true)
  reopen().setRegistryConsent(false)
  expect(reopen().hasRegistryConsent.value).toBe(false)
})

test('a consent from before the lookups were automatic does not count for them', () => {
  store.set('tiptil:rdap-privacy-acknowledged', '1')
  expect(reopen().hasRegistryConsent.value).toBe(false)
})

test('the assistant needs the switch and a model', () => {
  const settings = reopen()
  settings.setAssistant({ enabled: true })
  expect(settings.isAssistantReady.value).toBe(false)
  settings.setAssistant({ model: 'gemma4:26b', thinks: true })
  expect(reopen().isAssistantReady.value).toBe(true)
  settings.setAssistant({ enabled: false })
  expect(reopen().isAssistantReady.value).toBe(false)
  expect(reopen().assistant.value.model).toBe('gemma4:26b')
})

test('broken or blocked storage leaves the defaults', () => {
  store.set('tiptil:settings', '{oops')
  expect(reopen().assistant.value).toEqual({ enabled: false, url: 'http://localhost:11434', model: '', thinks: false })
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('blocked')
    },
  })
  expect(() => reopen().setRegistryConsent(true)).not.toThrow()
})

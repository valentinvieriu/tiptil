import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { computed, effectScope, ref, type EffectScope } from 'vue'
import { resetRdapBootstrapCacheForTests } from '~/composables/domain/rdap'
import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { useRegistryLookups } from '~/composables/useRegistryLookups'
import { allowAgentStep } from '~/composables/useWebMcp'

const makeResult = (domain: string): DomainResult => ({
  domain,
  status: DomainAvailabilityStatus.AVAILABLE,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
})

let scope: EffectScope
let store: Map<string, string>

beforeEach(() => {
  scope = effectScope()
  store = new Map()
  // The composable reads the stored consent when its page mounts; there is no page here.
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
  // The list of registries, with a made-up server for each ending.
  vi.stubGlobal('fetch', async () =>
    Response.json({
      version: '1.0',
      services: [
        [['dev'], ['https://dev.example/']],
        [['app'], ['https://app.example/']],
      ],
    }),
  )
  resetRdapBootstrapCacheForTests()
})

afterEach(() => {
  scope.stop()
  resetRdapBootstrapCacheForTests()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const setUp = async () => {
  const results = ref<DomainResult[]>([])
  const asked: string[] = []
  const lookups = scope.run(() =>
    useRegistryLookups({
      results,
      byDomain: computed(() => new Map(results.value.map(result => [result.domain, result]))),
      isChecking: ref(false),
      verify: async domain => {
        asked.push(domain)
        return null
      },
      onMoved: () => {},
    }),
  )!
  results.value = [makeResult('lumen.dev'), makeResult('lumen.app')]
  await vi.waitFor(() => expect(results.value.every(lookups.canAsk)).toBe(true))
  return { lookups, asked }
}

test('no registry is asked before the visitor agrees', async () => {
  const { lookups, asked } = await setUp()

  await lookups.request(['lumen.dev', 'lumen.app'])
  expect(lookups.pending.value).toEqual(['lumen.dev', 'lumen.app'])
  expect(lookups.pendingCounts.value).toEqual({ free: 2, unsure: 0 })
  expect(asked).toEqual([])

  lookups.answerConsent(false)
  expect(lookups.pending.value).toBeNull()
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(asked).toEqual([])
  expect(store.size).toBe(0)
})

test('once the visitor agrees, the names are asked, and later ones without a question', async () => {
  const { lookups, asked } = await setUp()

  await lookups.request(['lumen.dev'])
  lookups.answerConsent(true)
  // Busy at once, so nobody waiting on the page takes it for finished.
  expect(lookups.isBusy.value).toBe(true)
  await vi.waitFor(() => expect(asked).toEqual(['lumen.dev']))
  expect(store.get('tiptil:rdap-privacy-acknowledged')).toBe('1')

  await lookups.request(['lumen.app'])
  expect(lookups.pending.value).toBeNull()
  expect(asked).toEqual(['lumen.dev', 'lumen.app'])
})

test('a new search drops the open question', async () => {
  const { lookups, asked } = await setUp()
  await lookups.request(['lumen.dev'])
  lookups.reset()
  expect(lookups.pending.value).toBeNull()
  expect(asked).toEqual([])
})

test('an agent can use a control, but not agree for the visitor', () => {
  expect(allowAgentStep({ label: 'check 18 domains' })).toBe(true)
  expect(() => allowAgentStep({ label: 'ask the registry', confirm: 'Sends lumen.dev to the registry' })).toThrow(
    'Needs a person: "Sends lumen.dev to the registry". Ask them to press "ask the registry" themselves.',
  )
})

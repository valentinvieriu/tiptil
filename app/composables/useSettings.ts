import { computed, onMounted, ref } from 'vue'
import { DEFAULT_OLLAMA_URL } from '~/config/appConfig'

const SETTINGS_KEY = 'tiptil:settings'

export interface AssistantSettings {
  enabled: boolean
  // The address of the visitor's own Ollama.
  url: string
  model: string
  // Whether this model can think before it answers. Ollama rejects the request
  // when a model that cannot is told to.
  thinks: boolean
}

const readObject = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/**
 * What the visitor decided for this device. Everything that sends more than a
 * DNS question starts switched off: registry lookups and the assistant.
 */
export const createSettings = () => {
  // The visitor agreed that tiptil asks registries after each search, and that
  // registries then see the domains, the IP address and the time. An older
  // version stored a consent under a key of its own. That one was only about
  // lookups that the visitor starts, so it does not count here.
  const hasRegistryConsent = ref(false)
  const assistant = ref<AssistantSettings>({ enabled: false, url: DEFAULT_OLLAMA_URL, model: '', thinks: false })

  const isAssistantReady = computed(() => assistant.value.enabled && Boolean(assistant.value.model))

  const store = () => {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ registry: hasRegistryConsent.value ? 'auto' : 'ask', assistant: assistant.value }),
      )
    } catch {
      // The choices hold for this visit only.
    }
  }

  /** Reads what this device remembers. The page is prerendered, so call it once mounted. */
  const load = () => {
    try {
      const stored = readObject(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'))
      hasRegistryConsent.value = stored.registry === 'auto'
      const { enabled, url, model, thinks } = readObject(stored.assistant)
      assistant.value = {
        enabled: enabled === true,
        url: typeof url === 'string' && url ? url : DEFAULT_OLLAMA_URL,
        model: typeof model === 'string' ? model : '',
        thinks: thinks === true,
      }
    } catch {
      // Keep what was read, and the defaults for the rest.
    }
  }

  const setRegistryConsent = (agreed: boolean) => {
    hasRegistryConsent.value = agreed
    store()
  }

  const setAssistant = (change: Partial<AssistantSettings>) => {
    assistant.value = { ...assistant.value, ...change }
    store()
  }

  return {
    hasRegistryConsent,
    assistant,
    isAssistantReady,
    load,
    setRegistryConsent,
    setAssistant,
  }
}

export type Settings = ReturnType<typeof createSettings>

let shared: Settings | undefined
let isLoaded = false

/** The settings, shared by the search and the panel that shows them. */
export const useSettings = (): Settings => {
  const settings = (shared ??= createSettings())
  onMounted(() => {
    if (isLoaded) return
    isLoaded = true
    settings.load()
  })
  return settings
}

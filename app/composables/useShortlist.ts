import { ref, watch, onMounted } from 'vue'
import { DomainAvailabilityStatus } from '~/composables/domain/types'
import { generateLink } from '~/composables/domain/utils'
import { RESULT_TONES, type ResultTone } from '~/utils/resultPresentation'

export interface SavedDomain {
  domain: string
  tone: ResultTone
  href: string
  savedAt: number
}

const SAVED_KEY = 'tiptil:saved'
const RECENT_KEY = 'tiptil:recent'
const MAX_RECENT = 6

// Storage can be missing or throw (private windows, blocked site data), so
// every access degrades to in-memory state.
const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Non-persistent is fine; the list still works for this visit.
  }
}

// dan.com closed. Older versions linked there, so those rows get today's link.
const readSavedLink = (domain: string, href: unknown): string => {
  if (typeof href !== 'string' || !/^https?:\/\//i.test(href)) return ''
  return /^https?:\/\/(www\.)?dan\.com\//i.test(href)
    ? generateLink(domain, DomainAvailabilityStatus.INDETERMINATE)
    : href
}

/**
 * Reads the stored list. An older version of the page, or another tool, may
 * have written it, so a row with an unknown tone (such as "premium", which was
 * no proof of anything) reads as unsure until the name is checked again.
 */
export const readSavedDomains = (stored: unknown): SavedDomain[] => {
  if (!Array.isArray(stored)) return []

  return stored
    .filter((item): item is SavedDomain => typeof item?.domain === 'string')
    .map(({ domain, tone, href, savedAt }) => ({
      domain,
      tone: RESULT_TONES.includes(tone) ? tone : 'unclear',
      href: readSavedLink(domain, href),
      savedAt,
    }))
}

/**
 * Names the user starred and labels they searched, kept on this device only,
 * so comparing several name ideas doesn't depend on the current result set.
 */
export const useShortlist = () => {
  const saved = ref<SavedDomain[]>([])
  const recent = ref<string[]>([])

  onMounted(() => {
    saved.value = readSavedDomains(readJson<unknown>(SAVED_KEY, []))
    const storedRecent = readJson<string[]>(RECENT_KEY, [])
    recent.value = Array.isArray(storedRecent) ? storedRecent.filter(item => typeof item === 'string') : []

    watch(saved, value => writeJson(SAVED_KEY, value), { deep: true })
    watch(recent, value => writeJson(RECENT_KEY, value), { deep: true })
  })

  const isSaved = (domain: string) => saved.value.some(item => item.domain === domain)

  const save = (entry: Omit<SavedDomain, 'savedAt'>) => {
    if (!isSaved(entry.domain)) saved.value = [{ ...entry, savedAt: Date.now() }, ...saved.value]
  }

  const removeSaved = (domain: string) => {
    saved.value = saved.value.filter(item => item.domain !== domain)
  }

  /** Empties the list and returns what was in it, so that can be undone. */
  const clearSaved = (): SavedDomain[] => {
    const removed = saved.value
    saved.value = []
    return removed
  }

  /** Puts removed rows back, under any that were saved since. */
  const restoreSaved = (items: SavedDomain[]) => {
    saved.value = [...saved.value, ...items.filter(item => !isSaved(item.domain))]
  }

  // Keep a saved row's status in step with the freshest check of that name.
  const syncSaved = (domain: string, tone: ResultTone, href: string) => {
    const index = saved.value.findIndex(item => item.domain === domain)
    if (index === -1) return
    const current = saved.value[index]
    if (!current || (current.tone === tone && current.href === href)) return
    saved.value.splice(index, 1, { ...current, tone, href })
  }

  const addRecent = (label: string) => {
    recent.value = [label, ...recent.value.filter(item => item !== label)].slice(0, MAX_RECENT)
  }

  const clearRecent = () => {
    recent.value = []
  }

  return {
    saved,
    recent,
    isSaved,
    save,
    removeSaved,
    clearSaved,
    restoreSaved,
    syncSaved,
    addRecent,
    clearRecent,
  }
}

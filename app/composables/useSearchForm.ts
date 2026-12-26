import { computed, ref, watch, type Ref } from 'vue'
import { MAX_LISTED_NAMES } from '~/config/appConfig'
import { joinWords, parseDomainInput, readStoredEndings, splitList, toKnownEnding } from '~/utils/domainInput'
import { compareTlds, joinNames } from '~/utils/resultPresentation'
import { popularTLDs } from '~/utils/tlds'

const ENDINGS_KEY = 'tiptil:endings'

// One name, a list of names, or a text with spaces: a description, or a name of
// several words.
export type SearchRequest =
  | { kind: 'name'; label: string; domain?: string }
  | { kind: 'list'; labels: string[] }
  // The names that its words give when they are joined.
  | { kind: 'phrase'; text: string; labels: string[] }

export interface NameProblem {
  message: string
  suggestions: string[]
  // Soft problems (too short) only show after a submit attempt, so typing
  // the first letter doesn't flash an error.
  soft?: boolean
}

const NOT_LATIN: NameProblem = {
  message: 'tiptil cannot check accented or non-Latin letters yet.',
  suggestions: [],
}

export const findNameProblem = (label: string): NameProblem | null => {
  if (!label) return null

  if (/\s/.test(label)) {
    const joined = label.replace(/\s+/g, '')
    const hyphenated = label.replace(/\s+/g, '-')
    return {
      message: 'A name cannot contain spaces.',
      suggestions: [joined, hyphenated].filter(candidate => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(candidate)),
    }
  }

  if (/\P{ASCII}/u.test(label)) {
    return NOT_LATIN
  }

  if (/[^a-z0-9-]/.test(label)) {
    return { message: 'Use only the letters a to z, numbers, and hyphens.', suggestions: [] }
  }

  if (label.startsWith('-') || label.endsWith('-')) {
    const trimmed = label.replace(/^-+|-+$/g, '')
    return { message: 'A name cannot start or end with a hyphen.', suggestions: trimmed.length >= 2 ? [trimmed] : [] }
  }

  if (label.length > 63) {
    return { message: 'Use 63 characters or fewer.', suggestions: [] }
  }

  if (label.length < 2) {
    return { message: 'Use at least 2 characters.', suggestions: [], soft: true }
  }

  return null
}

/**
 * The names and the endings to check. The form shows this state, and links and
 * agents change the same state, so all of them follow the same rules.
 *
 * `canSuggest`: an AI model is connected, so any text can be searched for.
 */
export const useSearchForm = ({ canSuggest = ref(false) }: { canSuggest?: Ref<boolean> } = {}) => {
  const name = ref('')
  const endings = ref<string[]>([...popularTLDs])
  const attempted = ref(false)

  const chosen = computed(() => new Set(endings.value))
  const orderedEndings = computed(() => [...endings.value].sort(compareTlds))

  // --- "lumen, pebble, tide" ---

  const items = computed(() => splitList(name.value)?.map(text => ({ text, ...parseDomainInput(text) })))
  const isList = computed(() => items.value !== undefined)
  const validItems = computed(() => items.value?.filter(({ label }) => label && !findNameProblem(label)) ?? [])
  const allListed = computed(() => Array.from(new Set(validItems.value.map(({ label }) => label))))
  const listed = computed(() => allListed.value.slice(0, MAX_LISTED_NAMES))
  const leftOut = computed(() => items.value?.filter(item => !validItems.value.includes(item)) ?? [])

  // --- "quiet backup" ---

  const isPhrase = computed(() => !isList.value && /\S\s+\S/.test(name.value))
  const joined = computed(() => (isPhrase.value ? joinWords(name.value) : []))

  // --- "lumen", "lumen.io" ---

  const parsed = computed(() => parseDomainInput(isPhrase.value || isList.value ? '' : name.value))
  const knownSuffix = computed(() => toKnownEnding(parsed.value.suffix) ?? '')

  // Endings that were typed with a name and are not chosen yet.
  const newEndings = computed(() => {
    const typed = isList.value ? validItems.value.map(({ suffix }) => toKnownEnding(suffix) ?? '') : [knownSuffix.value]
    return Array.from(new Set(typed)).filter(ending => ending && !chosen.value.has(ending))
  })
  const addsSuffix = computed(() => newEndings.value.length > 0)
  // How many endings a check covers.
  const count = computed(() => endings.value.length + newEndings.value.length)

  const problem = computed((): NameProblem | null => {
    if (isList.value) {
      return listed.value.length > 0 ? null : { message: 'None of these can be a domain name.', suggestions: [] }
    }
    if (!isPhrase.value) return findNameProblem(parsed.value.label)
    return canSuggest.value || joined.value.length > 0 ? null : NOT_LATIN
  })
  const visibleProblem = computed(() => (problem.value?.soft && !attempted.value ? null : problem.value))
  const label = computed(() => (problem.value ? '' : parsed.value.label))
  // The names that a check of this text puts on the sheet. For a phrase, without an AI model.
  const labels = computed(() => {
    if (problem.value) return []
    if (isList.value) return listed.value
    if (isPhrase.value) return joined.value
    return parsed.value.label ? [parsed.value.label] : []
  })
  const canSubmit = computed(() => (isPhrase.value || isList.value || Boolean(parsed.value.label)) && count.value > 0)

  const listNote = computed(() => {
    const parts: string[] = []
    if (leftOut.value.length > 0) {
      const names = leftOut.value.map(({ text }) => `“${text}”`)
      const shown = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names
      parts.push(
        `${joinNames(shown)} cannot be a domain name, so tiptil leaves ${names.length === 1 ? 'it' : 'them'} out.`,
      )
    }
    if (allListed.value.length > MAX_LISTED_NAMES) {
      parts.push(`tiptil checks the first ${MAX_LISTED_NAMES} names of a list.`)
    }
    if (newEndings.value.length > 0) parts.push(`tiptil will add ${joinNames(newEndings.value)} to your endings.`)
    return parts.join(' ')
  })

  // What tiptil made of the input, when that is not what was typed.
  const note = computed(() => {
    if (isList.value && !problem.value) return listNote.value
    if (problem.value || !parsed.value.label || !parsed.value.rewritten) return ''
    const quoted = `“${parsed.value.label}”`

    if (knownSuffix.value) {
      return addsSuffix.value
        ? `tiptil will check ${quoted} and add ${knownSuffix.value} to your endings.`
        : `tiptil will check ${quoted}. Your endings already include ${knownSuffix.value}.`
    }

    return parsed.value.suffix
      ? `tiptil does not know that ending. It will check ${quoted} with the endings that you choose below.`
      : `tiptil will check ${quoted}.`
  })

  /** Makes a request of the form, or returns null and shows why it cannot. */
  const submit = (): SearchRequest | null => {
    attempted.value = true
    if (!canSubmit.value || problem.value) return null
    if (isPhrase.value) {
      return { kind: 'phrase', text: name.value.trim().replace(/\s+/g, ' '), labels: joined.value }
    }
    if (newEndings.value.length > 0) endings.value = [...endings.value, ...newEndings.value]
    if (isList.value) {
      attempted.value = false
      return { kind: 'list', labels: listed.value }
    }

    const suffix = knownSuffix.value
    name.value = parsed.value.label
    attempted.value = false
    return { kind: 'name', label: name.value, domain: suffix ? name.value + suffix : undefined }
  }

  // Set when a link, not the visitor, changed the endings, so opening a
  // shared link does not overwrite the endings this device remembers.
  let skipPersist = false

  /** Fills the form from a link. */
  const fill = (request: { name?: string; tlds?: string[] }) => {
    if (request.tlds) {
      const next = [...request.tlds]
      const isSame = next.length === endings.value.length && next.every(tld => chosen.value.has(tld))
      if (!isSame) {
        skipPersist = true
        endings.value = next
      }
    }

    if (request.name !== undefined) {
      name.value = request.name
      attempted.value = false
    }
  }

  /** Adds endings that a tool asked for. The visitor did not choose them, so they are not remembered. */
  const addEndings = (tlds: string[]) => fill({ tlds: Array.from(new Set([...endings.value, ...tlds])) })

  // A comparison can add a column without changing the last search or its link.
  const beforeComparison = ref<string[]>()
  const searchEndings = computed(() => beforeComparison.value ?? orderedEndings.value)
  const useAllEndings = () => {
    beforeComparison.value = undefined
  }
  watch(endings, useAllEndings, { flush: 'sync' })
  const addComparedEndings = (tlds: string[]) => {
    const current = searchEndings.value
    addEndings(tlds)
    if (current.length !== endings.value.length) beforeComparison.value = current
  }

  /** Reads the endings this device remembers and keeps them up to date. Call it once mounted. */
  const remember = () => {
    try {
      const stored = readStoredEndings(localStorage.getItem(ENDINGS_KEY))
      if (stored) endings.value = stored
    } catch {
      // Keep the default endings.
    }

    watch(endings, value => {
      if (skipPersist) {
        skipPersist = false
        return
      }
      try {
        localStorage.setItem(ENDINGS_KEY, JSON.stringify(value))
      } catch {
        // The choice just won't persist.
      }
    })
  }

  return {
    name,
    endings,
    orderedEndings,
    count,
    isList,
    isPhrase,
    joined,
    label,
    labels,
    problem,
    visibleProblem,
    canSubmit,
    note,
    submit,
    fill,
    addEndings,
    addComparedEndings,
    searchEndings,
    useAllEndings,
    remember,
  }
}

export type SearchForm = ReturnType<typeof useSearchForm>

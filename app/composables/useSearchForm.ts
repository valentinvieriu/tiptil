import { computed, ref, watch, type Ref } from 'vue'
import { compareTlds } from '~/utils/resultPresentation'
import { joinWords, parseDomainInput, readStoredEndings, toKnownEnding } from '~/utils/domainInput'
import { popularTLDs } from '~/utils/tlds'

const ENDINGS_KEY = 'tiptil:endings'

// One name, or a text with spaces: a description, or a name of several words.
export type SearchRequest =
  | { kind: 'name'; label: string }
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
 * The name and the endings to check. The form shows this state, and links and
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

  const isPhrase = computed(() => /\S\s+\S/.test(name.value))
  const joined = computed(() => (isPhrase.value ? joinWords(name.value) : []))
  const parsed = computed(() => parseDomainInput(isPhrase.value ? '' : name.value))
  const knownSuffix = computed(() => toKnownEnding(parsed.value.suffix) ?? '')
  const addsSuffix = computed(() => Boolean(knownSuffix.value) && !chosen.value.has(knownSuffix.value))
  // How many endings a check covers, with one that was typed in the name.
  const count = computed(() => endings.value.length + (addsSuffix.value ? 1 : 0))

  const problem = computed(() => {
    if (!isPhrase.value) return findNameProblem(parsed.value.label)
    return canSuggest.value || joined.value.length > 0 ? null : NOT_LATIN
  })
  const visibleProblem = computed(() => (problem.value?.soft && !attempted.value ? null : problem.value))
  const label = computed(() => (problem.value ? '' : parsed.value.label))
  const canSubmit = computed(() => (isPhrase.value || Boolean(parsed.value.label)) && count.value > 0)

  // What tiptil made of the input, when that is not what was typed.
  const note = computed(() => {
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
    if (addsSuffix.value) endings.value = [...endings.value, knownSuffix.value]

    name.value = parsed.value.label
    attempted.value = false
    return { kind: 'name', label: name.value.toLowerCase() }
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
    isPhrase,
    joined,
    label,
    problem,
    visibleProblem,
    canSubmit,
    note,
    submit,
    fill,
    addEndings,
    remember,
  }
}

export type SearchForm = ReturnType<typeof useSearchForm>

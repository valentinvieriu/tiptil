import { computed, ref, watch } from 'vue'
import { compareTlds, type TldGroup } from '~/utils/resultPresentation'
import { parseDomainInput, readStoredEndings, toKnownEnding } from '~/utils/domainInput'
import { popularTLDs } from '~/utils/tlds'

const ENDINGS_KEY = 'tiptil:endings'

export interface SearchRequest {
  label: string
  tlds: string[]
}

export interface NameProblem {
  message: string
  suggestions: string[]
  // Soft problems (too short) only show after a submit attempt, so typing
  // the first letter doesn't flash an error.
  soft?: boolean
}

export type GroupState = 'all' | 'some' | 'none'

const findProblem = (label: string): NameProblem | null => {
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
    return { message: 'tiptil cannot check accented or non-Latin letters yet.', suggestions: [] }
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
 */
export const useSearchForm = () => {
  const name = ref('')
  const endings = ref<string[]>([...popularTLDs])
  const attempted = ref(false)

  const chosen = computed(() => new Set(endings.value))
  const orderedEndings = computed(() => [...endings.value].sort(compareTlds))

  const parsed = computed(() => parseDomainInput(name.value))
  const knownSuffix = computed(() => toKnownEnding(parsed.value.suffix) ?? '')
  const addsSuffix = computed(() => Boolean(knownSuffix.value) && !chosen.value.has(knownSuffix.value))
  // How many domains a check covers, with an ending that was typed in the name.
  const count = computed(() => endings.value.length + (addsSuffix.value ? 1 : 0))

  const problem = computed(() => findProblem(parsed.value.label))
  const visibleProblem = computed(() => (problem.value?.soft && !attempted.value ? null : problem.value))
  const label = computed(() => (problem.value ? '' : parsed.value.label))
  const canSubmit = computed(() => Boolean(parsed.value.label) && count.value > 0)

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

  // The first ending can print behind the typed name while the name is plain.
  const isPlainName = computed(() => !parsed.value.suffix && !parsed.value.rewritten && !problem.value)

  const countInGroup = (group: TldGroup): number => group.tlds.filter(tld => chosen.value.has(tld)).length

  const groupState = (group: TldGroup): GroupState => {
    const chosenCount = countInGroup(group)
    if (chosenCount === 0) return 'none'
    return chosenCount === group.tlds.length ? 'all' : 'some'
  }

  const setGroup = (group: TldGroup, on: boolean) => {
    const members = new Set(group.tlds)
    endings.value = on
      ? Array.from(new Set([...endings.value, ...group.tlds]))
      : endings.value.filter(tld => !members.has(tld))
  }

  /** Makes a request of the form, or returns null and shows why it cannot. */
  const submit = (): SearchRequest | null => {
    attempted.value = true
    if (!parsed.value.label || problem.value) return null
    if (addsSuffix.value) endings.value = [...endings.value, knownSuffix.value]
    if (endings.value.length === 0) return null

    name.value = parsed.value.label
    attempted.value = false
    return { label: name.value.toLowerCase(), tlds: orderedEndings.value }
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
    label,
    problem,
    visibleProblem,
    canSubmit,
    note,
    isPlainName,
    countInGroup,
    groupState,
    setGroup,
    submit,
    fill,
    remember,
  }
}

export type SearchForm = ReturnType<typeof useSearchForm>

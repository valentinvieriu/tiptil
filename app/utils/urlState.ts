import { parseDomainInput, splitList, toKnownEnding } from './domainInput'
import { ALL_TLDS, TLD_GROUPS, compareTlds } from './resultPresentation'

/*
 * A search lives in the URL fragment: #name=lumen&groups=popular&tlds=de,fr
 * Several names: #names=lumen,pebble,tide&tlds=com
 *
 * The fragment, unlike a ?query, is never sent to the server, so a shared or
 * agent-built link keeps the promise that no tiptil server sees the name.
 * Query parameters are still read, for links built by hand, and the page
 * moves them into the fragment at once. The documented format is in
 * public/llms.txt; keep the two in step.
 */

export interface UrlRequest {
  // The name as given, or several with commas between them. The form validates
  // it like typed input.
  name?: string
  // Known endings to check, with a leading dot, in curated order; "br" in a
  // link gives ".com.br". Undefined means the link did not choose endings, so
  // the visitor's selection stays.
  tlds?: string[]
  // Endings and groups tiptil does not know, as display text.
  ignored: string[]
  // Ask the registries (RDAP) about free names once the check ends. The
  // visitor still has to agree before any registry is contacted.
  verify: boolean
  // Start the check right away; run=0 only fills in the form.
  run: boolean
}

export interface UrlView {
  names: string[]
  tlds: string[]
}

// Every parameter the page reads, aliases included. "search", "filter" and
// "taken" set up a list that older versions had. They do nothing now, but the
// page still moves them out of a ?query.
export const URL_PARAM_KEYS = [
  'names',
  'name',
  'q',
  'domain',
  'groups',
  'group',
  'tlds',
  'tld',
  'endings',
  'search',
  'filter',
  'taken',
  'verify',
  'rdap',
  'run',
] as const

const GROUP_KEYS = new Set<string>(TLD_GROUPS.map(group => group.key))

/** True for a fragment that carries a search, not a plain anchor like #why-trust. */
export const isStateHash = (hash: string): boolean => hash.replace(/^#/, '').includes('=')

/**
 * Collects parameters from the fragment and the query string. The fragment
 * wins when both name the same parameter.
 */
export const readUrlParams = (hash: string, search: string): URLSearchParams => {
  const params = new URLSearchParams(search.replace(/^\?/, ''))
  if (isStateHash(hash)) {
    new URLSearchParams(hash.replace(/^#/, '')).forEach((_, key) => params.delete(key))
    new URLSearchParams(hash.replace(/^#/, '')).forEach((value, key) => params.append(key, value))
  }
  return params
}

const first = (params: URLSearchParams, ...keys: string[]): string | undefined => {
  for (const key of keys) {
    const value = params.get(key)
    if (value !== null) return value
  }
  return undefined
}

const list = (params: URLSearchParams, ...keys: string[]): string[] | undefined => {
  if (!keys.some(key => params.has(key))) return undefined
  return keys
    .flatMap(key => params.getAll(key))
    .flatMap(value => value.split(/[\s,]+/))
    .map(value => value.trim().toLowerCase())
    .filter(Boolean)
}

const parseFlag = (value: string | undefined): boolean | undefined => {
  if (value === undefined) return undefined
  const normalized = value.trim().toLowerCase()
  if (['', '1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false
  return undefined
}

export const parseUrlRequest = (params: URLSearchParams): UrlRequest => {
  const ignored: string[] = []
  const name = list(params, 'names')?.join(', ') || first(params, 'name', 'q', 'domain')?.trim() || undefined

  const groups = list(params, 'groups', 'group')
  const endings = list(params, 'tlds', 'tld', 'endings')
  let tlds: string[] | undefined

  if (groups || endings) {
    const chosen = new Set<string>()

    groups?.forEach(group => {
      if (group === 'all') {
        ALL_TLDS.forEach(tld => chosen.add(tld))
      } else if (GROUP_KEYS.has(group)) {
        TLD_GROUPS.find(candidate => candidate.key === group)?.tlds.forEach(tld => chosen.add(tld))
      } else {
        ignored.push(`group “${group}”`)
      }
    })

    endings?.forEach(value => {
      const ending = toKnownEnding(value)
      if (ending) chosen.add(ending)
      else ignored.push(`.${value.replace(/^\.+/, '')}`)
    })

    tlds = Array.from(chosen).sort(compareTlds)
  } else if (name) {
    // "#name=lumen.ai" alone means that one domain, not lumen with every
    // ending the visitor happened to select last time.
    const suffixes = (splitList(name) ?? [name]).map(item => parseDomainInput(item).suffix)
    if (suffixes.every(Boolean)) {
      const known = suffixes.map(suffix => ({ suffix, ending: toKnownEnding(suffix) }))
      tlds = Array.from(new Set(known.flatMap(({ ending }) => ending ?? []))).sort(compareTlds)
      ignored.push(...known.filter(({ ending }) => !ending).map(({ suffix }) => suffix))
    }
  }

  return {
    name,
    tlds,
    ignored: Array.from(new Set(ignored)),
    verify: parseFlag(first(params, 'verify', 'rdap')) ?? false,
    run: parseFlag(first(params, 'run')) ?? true,
  }
}

/**
 * Writes a search as a fragment. Whole groups are written as groups=, so the
 * link stays short when the visitor picked "popular" rather than 18 endings.
 */
export const buildUrlHash = ({ names, tlds }: UrlView): string => {
  const remaining = new Set(tlds.map(tld => tld.toLowerCase()))
  const groups: string[] = []

  TLD_GROUPS.forEach(group => {
    if (group.tlds.every(tld => remaining.has(tld))) {
      groups.push(group.key)
      group.tlds.forEach(tld => remaining.delete(tld))
    }
  })

  const parts: Array<[key: string, values: string[]]> = [
    [names.length > 1 ? 'names' : 'name', names],
    ['groups', groups],
    [
      'tlds',
      Array.from(remaining)
        .sort(compareTlds)
        .map(tld => tld.replace(/^\./, '')),
    ],
  ]

  // Commas stay readable in the address bar.
  const written = parts.filter(([, values]) => values.length > 0)
  return `#${written.map(([key, values]) => `${key}=${values.map(encodeURIComponent).join(',')}`).join('&')}`
}

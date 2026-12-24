import { parseDomainInput } from './domainInput'
import { ALL_TLDS, TLD_GROUPS, compareTlds, type TldGroupKey } from './resultPresentation'

/*
 * A search lives in the URL fragment: #name=lumen&groups=popular&tlds=de,fr
 *
 * The fragment, unlike a ?query, is never sent to the server, so a shared or
 * agent-built link keeps the promise that no tiptil server sees the name.
 * Query parameters are still read, for links built by hand, and the page
 * moves them into the fragment at once. The documented format is in
 * public/llms.txt; keep the two in step.
 */

export type ResultFilter = 'all' | TldGroupKey

export interface UrlRequest {
  // The name as given; the form validates it like typed input.
  name?: string
  // Known endings to check, with a leading dot, in curated order. Undefined
  // means the link did not choose endings, so the visitor's selection stays.
  tlds?: string[]
  // Endings and groups tiptil does not know, as display text.
  ignored: string[]
  search?: string
  filter?: ResultFilter
  taken?: boolean
  // Ask the registries (RDAP) about free names once the check ends. The
  // visitor still has to agree before any registry is contacted.
  verify: boolean
  // Start the check right away; run=0 only fills in the form.
  run: boolean
}

export interface UrlView {
  label: string
  tlds: string[]
  search?: string
  filter?: ResultFilter
  taken?: boolean
}

// Every parameter the page reads, aliases included.
export const URL_PARAM_KEYS = [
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
const RESULT_FILTERS = new Set<string>(['all', ...GROUP_KEYS])
const KNOWN_TLDS = new Set(ALL_TLDS)
const MAX_SEARCH_LENGTH = 100

/** True for a fragment that carries a search, not a plain anchor like #saved. */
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

const toEnding = (value: string) => `.${value.replace(/^\.+/, '')}`

export const parseUrlRequest = (params: URLSearchParams): UrlRequest => {
  const ignored: string[] = []
  const name = first(params, 'name', 'q', 'domain')?.trim() || undefined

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
      const ending = toEnding(value)
      if (KNOWN_TLDS.has(ending)) chosen.add(ending)
      else ignored.push(ending)
    })

    tlds = Array.from(chosen).sort(compareTlds)
  } else if (name) {
    // "#name=lumen.ai" alone means that one domain, not lumen with every
    // ending the visitor happened to select last time.
    const { suffix } = parseDomainInput(name)
    if (suffix) {
      if (KNOWN_TLDS.has(suffix)) {
        tlds = [suffix]
      } else {
        tlds = []
        ignored.push(suffix)
      }
    }
  }

  const filterValue = first(params, 'filter')?.trim().toLowerCase()
  const filter = filterValue && RESULT_FILTERS.has(filterValue) ? (filterValue as ResultFilter) : undefined
  if (filterValue && !filter) ignored.push(`filter “${filterValue}”`)

  const search = first(params, 'search')?.trim().slice(0, MAX_SEARCH_LENGTH) || undefined

  return {
    name,
    tlds,
    ignored: Array.from(new Set(ignored)),
    search,
    filter,
    taken: parseFlag(first(params, 'taken')),
    verify: parseFlag(first(params, 'verify', 'rdap')) ?? false,
    run: parseFlag(first(params, 'run')) ?? true,
  }
}

// Commas and dots stay readable in the address bar.
const encodeValue = (value: string) => encodeURIComponent(value).replace(/%2C/gi, ',')

/**
 * Writes a search as a fragment. Whole groups are written as groups=, so the
 * link stays short when the visitor picked "popular" rather than 18 endings.
 */
export const buildUrlHash = (view: UrlView): string => {
  const remaining = new Set(view.tlds.map(tld => tld.toLowerCase()))
  const groups: string[] = []

  TLD_GROUPS.forEach(group => {
    if (group.tlds.every(tld => remaining.has(tld))) {
      groups.push(group.key)
      group.tlds.forEach(tld => remaining.delete(tld))
    }
  })

  const parts: Array<[string, string]> = [['name', view.label]]
  if (groups.length) parts.push(['groups', groups.join(',')])
  if (remaining.size) {
    parts.push([
      'tlds',
      Array.from(remaining)
        .sort(compareTlds)
        .map(tld => tld.replace(/^\./, ''))
        .join(','),
    ])
  }
  if (view.search?.trim()) parts.push(['search', view.search.trim()])
  if (view.filter && view.filter !== 'all') parts.push(['filter', view.filter])
  if (view.taken) parts.push(['taken', '1'])

  return `#${parts.map(([key, value]) => `${key}=${encodeValue(value)}`).join('&')}`
}

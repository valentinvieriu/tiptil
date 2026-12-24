import { popularTLDs, countryTLDs, customTLDs, namecheapTLDs } from '~/utils/tlds'
import { KNOWN_WILDCARD_TLDS, THIRD_LEVEL_ONLY_TLDS } from '~/config/appConfig'

const normalize = (entry: string): string => entry.toLowerCase().replace(/^\.+/, '')

const knownTldEntries = [
  ...popularTLDs,
  ...countryTLDs,
  ...customTLDs,
  ...namecheapTLDs,
  ...Array.from(KNOWN_WILDCARD_TLDS),
]

// Sort longest-first so .co.uk is matched before .uk.
const knownTldsSorted: string[] = Array.from(new Set(knownTldEntries.map(normalize)))
  .filter(entry => entry.length > 0)
  .sort((a, b) => b.length - a.length)

/**
 * Resolve the TLD (with leading dot) for a domain by longest-suffix match
 * against the union of TLD lists shipped with the app. Falls back to the last
 * label if no known suffix matches.
 *
 * Returns the suffix without the leading dot trimmed (so consumers can prefix
 * `.` consistently), and `null` when the input has no dots.
 */
export const resolveTld = (domain: string): string | null => {
  const lower = domain.toLowerCase()
  if (!lower.includes('.')) return null

  for (const candidate of knownTldsSorted) {
    if (lower.endsWith(`.${candidate}`)) return candidate
  }

  const parts = lower.split('.')
  return parts[parts.length - 1] || null
}

export const isKnownWildcardTld = (tld: string | null): boolean =>
  tld !== null && (KNOWN_WILDCARD_TLDS.has(tld) || KNOWN_WILDCARD_TLDS.has(`.${tld}`))

// Own keys only: the TLD can be anything a visitor types, "constructor" included.
const getSoldZone = (tld: string): string | null =>
  Object.hasOwn(THIRD_LEVEL_ONLY_TLDS, tld) ? (THIRD_LEVEL_ONLY_TLDS[tld] ?? null) : null

/**
 * The ending to check for a given one, both with a leading dot. ".br" becomes
 * ".com.br", because the .br registry sells only names one level down. Every
 * other ending comes back unchanged.
 */
export const getSoldEnding = (ending: string): string => {
  const zone = getSoldZone(normalize(ending))
  return zone ? `.${zone}` : ending
}

/**
 * For a second-level name under a registry that only sells third-level names
 * (label.br rather than label.com.br), returns the zone where names are sold.
 */
export const getThirdLevelOnlyZone = (domain: string): string | null => {
  const labels = domain.toLowerCase().replace(/\.$/, '').split('.')
  const tld = labels[1]
  if (labels.length !== 2 || !tld) return null
  return getSoldZone(tld)
}

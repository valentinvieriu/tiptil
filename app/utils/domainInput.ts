import { getSoldEnding } from '~/composables/domain/tld'
import { ALL_TLDS } from './resultPresentation'

const KNOWN_ENDINGS = new Set(ALL_TLDS)

/**
 * The ending tiptil checks for a given one, with or without its dot, or
 * undefined when tiptil does not know it. An ending whose registry sells only
 * names one level down becomes the one it sells: "br" gives ".com.br".
 */
export const toKnownEnding = (value: string): string | undefined => {
  const ending = getSoldEnding(`.${value.trim().toLowerCase().replace(/^\.+/, '')}`)
  return KNOWN_ENDINGS.has(ending) ? ending : undefined
}

/**
 * Accept what people paste: "https://www.Lumen.ai/pricing" becomes the label
 * "lumen" plus the suffix ".ai", and "lumen.br" the label "lumen" plus
 * ".com.br", the ending that registry sells. Shared by the form and the URL
 * reader, so a link and a typed name are read the same way.
 */
export const parseDomainInput = (raw: string) => {
  let value = raw.trim().toLowerCase()
  const original = value
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '')
    .replace(/\.+$/, '')

  const dot = value.indexOf('.')
  const label = dot === -1 ? value : value.slice(0, dot)
  const suffix = dot === -1 ? '' : getSoldEnding(value.slice(dot))

  return { label, suffix, rewritten: label !== original }
}

/**
 * Reads the endings this device remembers, as the form stored them (a JSON
 * list). Endings that changed since then are mapped and unknown ones dropped.
 * Returns undefined when nothing usable is left, so the default stays.
 */
export const readStoredEndings = (stored: string | null): string[] | undefined => {
  let value: unknown
  try {
    value = JSON.parse(stored ?? 'null')
  } catch {
    return undefined
  }
  if (!Array.isArray(value)) return undefined

  const known = value
    .map(item => (typeof item === 'string' ? toKnownEnding(item) : undefined))
    .filter(ending => ending !== undefined)
  return known.length > 0 ? Array.from(new Set(known)) : undefined
}

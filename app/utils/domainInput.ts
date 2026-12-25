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

// Words that carry no meaning in a name.
const SMALL_WORDS = new Set(
  'a an the for of to and or with my our your in on at by is are that this which who it i we want need some'.split(' '),
)
const MAX_JOINED = 4
// Up to this many words can be a name as they are. More are a description.
const MAX_WORDS_IN_NAME = 3

const splitWords = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/\s+/)
    .map(word => word.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, ''))
    .filter(Boolean)

/** True for a text that describes something, and is not just a name with spaces. */
export const isDescription = (text: string): boolean => splitWords(text).length > MAX_WORDS_IN_NAME

/**
 * The names that a text with spaces can give without any help: "quiet backup"
 * becomes "quietbackup" and "quiet-backup". From a longer description, words
 * that stand next to each other are joined, without small words such as "for".
 */
export const joinWords = (text: string): string[] => {
  const words = splitWords(text)
  const pairs = words.flatMap((word, index) => {
    const next = words[index + 1]
    return next && !SMALL_WORDS.has(word) && !SMALL_WORDS.has(next) ? [word + next] : []
  })
  const telling = words.filter(word => !SMALL_WORDS.has(word)).join('')
  const names = words.length <= MAX_WORDS_IN_NAME ? [words.join(''), words.join('-')] : pairs.length ? pairs : [telling]
  return Array.from(new Set(names))
    .filter(name => name.length >= 2 && name.length <= 63)
    .slice(0, MAX_JOINED)
}

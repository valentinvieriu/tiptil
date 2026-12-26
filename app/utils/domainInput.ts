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

// Zones that a registry keeps for itself one level down, such as com.au or
// net.br. Under these, "lumen.com.au" has the label "lumen", not "com", also
// when tiptil does not check that ending.
const SECOND_LEVEL = /^(ac|co|com|edu|gov|ltd|mil|net|org|plc)$/
const OTHER_ZONES = new Set(['me.uk', 'ne.jp', 'or.jp', 'go.jp', 'or.kr', 'id.au'])

const isRegistryZone = (labels: string[]): boolean =>
  (labels.at(-1)?.length === 2 && SECOND_LEVEL.test(labels.at(-2) ?? '')) || OTHER_ZONES.has(labels.slice(-2).join('.'))

/** How many labels at the end of a domain are its ending. */
const countEndingLabels = (labels: string[]): number => {
  // The longest known ending wins: .co.uk before .uk. At least one label stays for the name.
  for (let count = labels.length - 1; count > 1; count--) {
    if (KNOWN_ENDINGS.has(`.${labels.slice(-count).join('.')}`)) return count
  }
  return labels.length > 2 && isRegistryZone(labels) ? 2 : 1
}

/**
 * Accept what people paste: "https://www.Lumen.ai/pricing" becomes the label
 * "lumen" plus the suffix ".ai", "shop.lumen.co.uk" the label "lumen" plus
 * ".co.uk", and "lumen.br" the label "lumen" plus ".com.br", the ending that
 * registry sells. Shared by the form and the URL reader, so a link and a typed
 * name are read the same way.
 */
export const parseDomainInput = (raw: string) => {
  const original = raw.trim().toLowerCase()
  const host = original
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '')
    .replace(/\.+$/, '')

  const labels = host.split('.')
  if (labels.length === 1) return { label: host, suffix: '', rewritten: host !== original }

  const count = countEndingLabels(labels)
  return {
    // Whatever stands before it, such as "shop.", is part of the same domain.
    label: labels.at(-count - 1) ?? '',
    suffix: getSoldEnding(`.${labels.slice(-count).join('.')}`),
    rewritten: true,
  }
}

/**
 * The names in a text such as "lumen, pebble, tide" or in a pasted column, or
 * null when it is not a list. Every part must be one word: with "a backup tool,
 * fast and quiet" the visitor describes something.
 */
export const splitList = (text: string): string[] | null => {
  const parts = text
    .split(/[,;\n]+/)
    .map(part => part.trim())
    .filter(Boolean)
  return parts.length > 1 && parts.every(part => !/\s/.test(part)) ? parts : null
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

const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

// Keep unrelated numbers such as "a notebook for 3 hikers" out of the limit.
const NAME_COUNT = new RegExp(
  String.raw`\b(\d{1,2}|${NUMBERS.join('|')})\s+` +
    String.raw`(?:(?:short|shorter|catchy|unique|playful|creative|brand|domain|business|company|project|product|app|website|new|different|possible|available|good|great|memorable|fun)\s+){0,4}` +
    String.raw`(?:names?|ideas?|options?|suggestions?|domains?|alternatives?)\b`,
  'i',
)

export const requestedNames = (text: string): number | undefined => {
  const word = NAME_COUNT.exec(text)?.[1]?.toLowerCase()
  if (!word) return undefined
  return Number(word) || NUMBERS.indexOf(word) + 1 || undefined
}

/** True for a text that describes something, and is not just a name with spaces. */
export const isDescription = (text: string): boolean =>
  splitWords(text).length > MAX_WORDS_IN_NAME || requestedNames(text) !== undefined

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

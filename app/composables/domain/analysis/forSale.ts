import type { DnsResponse } from '~/utils/DohResolver'
import { DNS_RECORD_TYPE_TXT, DNS_STATUS_NOERROR } from '../constants'
import type { ForSaleNotice } from '../types'
import { getOwnRecords } from './interpretation'

// Reads the "_for-sale" TXT record of RFC 10023. Each record is
// "v=FORSALE1;" plus at most one of furi= (link), ftxt= (text), fval= (price)
// or fcod= (a code for the seller's partners, ignored here). A record with no
// readable content still means that the name is for sale.
//
// Strangers write this text, so nothing goes through unchecked.

const VERSION_TAG = 'v=FORSALE1;'
const MAX_TEXT_LENGTH = 200
const MAX_URL_LENGTH = 300

export const getForSaleName = (domain: string): string => `_for-sale.${domain}`

/**
 * Returns the raw text of a TXT record. Google sends it as is; Cloudflare
 * sends quoted strings with \" and \\ escapes and other bytes as \DDD.
 */
export const decodeTxtData = (data: string): string => {
  if (!data.startsWith('"')) return data

  const encoder = new TextEncoder()
  const bytes: number[] = []
  for (const [, quoted = ''] of data.matchAll(/"((?:[^"\\]|\\.)*)"/gsu)) {
    for (const [, byte, escaped, plain] of quoted.matchAll(/\\(\d{3})|\\(.)|(.)/gsu)) {
      if (byte) bytes.push(Number(byte))
      else bytes.push(...encoder.encode(escaped ?? plain))
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

// Control characters become spaces. Invisible characters are removed: some
// change the text direction and can make a text read as something else.
const cleanText = (value: string): string | undefined => {
  const text = value
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  const characters = Array.from(text)
  if (characters.length <= MAX_TEXT_LENGTH) return text || undefined
  return `${characters
    .slice(0, MAX_TEXT_LENGTH - 1)
    .join('')
    .trimEnd()}…`
}

// Most trusted first, for a notice with more than one link.
const URL_SCHEMES = ['https:', 'http:', 'mailto:', 'tel:']

/**
 * Accepts web, mail and phone links only. A web link needs a public host name:
 * no user:password@ (it can fake the host), no IP address and no local name.
 */
export const cleanUrl = (value: string): string | undefined => {
  if (/[\s\p{Cc}\p{Cf}]/u.test(value)) return undefined

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }

  const isValid = {
    'https:': () => !url.username && !url.password && /\.[a-z][a-z0-9-]*[a-z0-9]\.?$/.test(url.hostname),
    'http:': () => !url.username && !url.password && /\.[a-z][a-z0-9-]*[a-z0-9]\.?$/.test(url.hostname),
    'mailto:': () => /^[^@?]+@[^@?]+$/.test(url.pathname),
    'tel:': () => /^tel:\+?[\d().-]+$/.test(url.href),
  }[url.protocol]

  return isValid?.() && url.href.length <= MAX_URL_LENGTH ? url.href : undefined
}

/** "EUR999.50" becomes "EUR 999.50". */
const cleanPrice = (value: string): string | undefined => {
  const match = /^([A-Z]{1,10}) ?(\d{1,15}(?:\.\d{1,18})?)$/.exec(value.trim())
  return match ? `${match[1]} ${match[2]}` : undefined
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const schemeRank = (url: string): number => URL_SCHEMES.findIndex(scheme => url.startsWith(scheme))

/**
 * Returns the owner's for-sale notice, or undefined without a valid record.
 * Only TXT records at exactly _for-sale.<domain> count, because a wildcard
 * CNAME can lead to someone else's record. Resolvers return records in random
 * order, so the choice between several is by value, not by position.
 */
export const parseForSaleNotice = (data: DnsResponse, domain: string): ForSaleNotice | undefined => {
  if (data.Status !== DNS_STATUS_NOERROR) return undefined

  const contents = getOwnRecords(data, getForSaleName(domain), DNS_RECORD_TYPE_TXT)
    .map(decodeTxtData)
    .filter(text => text.startsWith(VERSION_TAG))
    .map(text => text.slice(VERSION_TAG.length).trimStart())
  if (contents.length === 0) return undefined

  const read = (tag: string, clean: (value: string) => string | undefined): string[] =>
    contents
      .filter(content => content.startsWith(tag))
      .map(content => clean(content.slice(tag.length)))
      .filter(value => value !== undefined)
      .sort(compareText)

  const [url] = read('furi=', cleanUrl).sort((a, b) => schemeRank(a) - schemeRank(b))
  const [text] = read('ftxt=', cleanText)
  const [price] = read('fval=', cleanPrice)

  return { ...(url && { url }), ...(text && { text }), ...(price && { price }) }
}

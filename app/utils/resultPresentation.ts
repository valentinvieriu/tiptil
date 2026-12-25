import {
  DomainAvailabilityStatus,
  type DnsEvidence,
  type DnsOutcome,
  type DomainResult,
  type UnsureReason,
} from '~/composables/domain/types'
import { getRegistryServer } from '~/composables/domain/rdap'
import { resolveTld } from '~/composables/domain/tld'
import { generateLink } from '~/composables/domain/utils'
import { DNS_SERVICES } from '~/config/appConfig'
import { popularTLDs, countryTLDs, customTLDs } from '~/utils/tlds'

// How a result reads to a person, independent of the checker's internal
// status names.
// - confirmed: free in DNS, and the registry (RDAP) has no record either.
// - expiring: registered, but the registry is about to let it go.
// - forsale: registered, and the owner says in DNS that it is for sale.
// - reserved: nobody registered it, but the registry does not sell it.
// The order is how useful a result is to someone who wants the name.
export const RESULT_TONES = [
  'confirmed',
  'free',
  'unclear',
  'expiring',
  'forsale',
  'parked',
  'taken',
  'reserved',
  'error',
] as const
export type ResultTone = (typeof RESULT_TONES)[number]
export type BoardTone = ResultTone | 'pending' | 'skipped'

export const isFreeTone = (tone: BoardTone): boolean => tone === 'free' || tone === 'confirmed'

/** How a stamp is printed under its mark. */
export const getMarkLook = (tone: BoardTone): 'free' | 'unsure' | 'crossed' => {
  if (isFreeTone(tone)) return 'free'
  return tone === 'unclear' || tone === 'error' ? 'unsure' : 'crossed'
}

export type TldGroupKey = 'popular' | 'country' | 'modern'

/** The order in which the page explains the marks. */
export const GUIDE_TONES: ResultTone[] = [
  'free',
  'confirmed',
  'unclear',
  'expiring',
  'forsale',
  'parked',
  'taken',
  'reserved',
]

export interface TldGroup {
  key: TldGroupKey
  label: string
  blurb: string
  tlds: string[]
}

export const TLD_GROUPS: TldGroup[] = [
  { key: 'popular', label: 'Popular', blurb: 'The endings most people try first.', tlds: popularTLDs },
  { key: 'country', label: 'Country', blurb: 'Country endings, such as .de, .uk, and .jp.', tlds: countryTLDs },
  {
    key: 'modern',
    label: 'Modern',
    blurb: 'Newer endings for a topic or a brand, such as .fun and .pizza.',
    tlds: customTLDs,
  },
]

const tldOrder = new Map<string, number>()
const tldGroupByTld = new Map<string, TldGroupKey>()
TLD_GROUPS.forEach(group =>
  group.tlds.forEach(tld => {
    if (!tldOrder.has(tld)) tldOrder.set(tld, tldOrder.size)
    if (!tldGroupByTld.has(tld)) tldGroupByTld.set(tld, group.key)
  }),
)

export const ALL_TLDS = Array.from(tldOrder.keys())

// Curated order (popular first, .com leading) rather than alphabetical, so the
// endings people care about most are always at the top.
export const compareTlds = (a: string, b: string) =>
  (tldOrder.get(a) ?? Number.MAX_SAFE_INTEGER) - (tldOrder.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b)

export const getTldGroupKey = (tld: string): TldGroupKey | undefined => tldGroupByTld.get(tld)

// The catalog letters each ending group: A popular, B country, C modern.
export const GROUP_LETTERS: Record<TldGroupKey, string> = { popular: 'A', country: 'B', modern: 'C' }

export const splitDomain = (domain: string): { label: string; tld: string } => {
  const resolved = resolveTld(domain)
  if (!resolved) return { label: domain, tld: '' }
  const tld = `.${resolved}`
  return { label: domain.slice(0, -tld.length), tld }
}

export const getDomainTld = (domain: string) => splitDomain(domain).tld

const rdapStatusOf = (result: DomainResult) => result.rdapVerification?.status

/** True when the registry of this name cannot be asked from a browser. */
export const hasNoLookup = (result: DomainResult): boolean =>
  getRegistryServer(result.domain) === null || rdapStatusOf(result) === 'unsupported'

export const getResultTone = (result: DomainResult): ResultTone => {
  switch (result.status) {
    case DomainAvailabilityStatus.AVAILABLE:
      return rdapStatusOf(result) === 'not_found' ? 'confirmed' : 'free'
    case DomainAvailabilityStatus.REGISTERED: {
      const phase = result.rdapVerification?.phase
      if (phase === 'redemption' || phase === 'pending-delete') return 'expiring'
      if (result.forSale) return 'forsale'
      return result.isParkedByNs && rdapStatusOf(result) !== 'found' ? 'parked' : 'taken'
    }
    case DomainAvailabilityStatus.RESERVED:
      return 'reserved'
    case DomainAvailabilityStatus.ERROR:
      return 'error'
    case DomainAvailabilityStatus.INDETERMINATE:
    default:
      return 'unclear'
  }
}

/**
 * Why an unsure (or failed) result is unsure, so the page can offer the most
 * private next step that fits: check again after a missing answer, or ask the
 * registry or a registrar when DNS cannot decide it.
 */
export const getUnsureCause = (result: DomainResult): UnsureReason =>
  getResultTone(result) === 'error' ? 'no-answer' : (result.unsureReason ?? 'cannot-tell')

// Plain lowercase words; the catalog sets them as condensed caps in CSS.
export const TONE_LABELS: Record<BoardTone, string> = {
  free: 'likely free',
  confirmed: 'confirmed free',
  unclear: 'unsure',
  expiring: 'expiring',
  forsale: 'for sale',
  parked: 'parked',
  taken: 'taken',
  reserved: 'reserved',
  error: 'check failed',
  pending: 'checking',
  skipped: 'not checked',
}

// One-line explanations for the legend and first-run guide.
export const TONE_HINTS: Record<ResultTone, string> = {
  free: 'Public DNS has no record of it.',
  confirmed: 'The registry has no record of it either.',
  unclear: 'DNS cannot tell. The registry or a registrar can.',
  expiring: 'Its registration ended, but nobody else can register it yet.',
  forsale: 'Someone owns it and says that it is for sale.',
  parked: 'Someone registered it but does not use it. It is often for sale.',
  taken: 'Someone registered it.',
  reserved: 'Nobody registered it, but the registry does not sell it.',
  error: 'The check failed. Try again.',
}

const DNS_PROOF_LIMIT =
  'But DNS cannot prove it: a domain that expired a short time ago, or that is switched off, can look the same.'
const LIKELY_FREE = `Public DNS has no record of this domain, so it is likely free. ${DNS_PROOF_LIMIT}`

// What the tone means in practice, for the evidence panel and for agents.
export const TONE_MEANING: Record<ResultTone, string> = {
  confirmed:
    'The registry has no record of this domain, so you can very likely register it. But at checkout, the registrar can still show that the domain is reserved, or that it costs more than a normal domain.',
  free: `${LIKELY_FREE} Ask the registry before you buy it. The registrar gives the final answer at checkout.`,
  unclear:
    'DNS cannot tell if this domain is free. The registry can tell you, if it offers a lookup. A registrar can also tell you. Each of them sees the domain when you ask.',
  expiring:
    'The registration of this domain ended, but nobody else can register it yet. The registry still holds it, for the old owner or until it deletes it. tiptil cannot tell if or when the domain becomes free.',
  forsale:
    'Someone owns this domain and says in DNS that it is for sale. The price, the text and the link come from the owner. tiptil did not check them.',
  parked:
    'Someone registered this domain but uses it only for a parking page, a placeholder page that often shows ads. Parked domains are often for sale, usually for more than the price of a new domain.',
  taken: 'Someone registered this domain.',
  reserved:
    'Nobody registered this domain, but the registry says that it is not for sale. You cannot register it in the normal way.',
  error: 'The check failed before it got an answer. If you run the check again, it usually works.',
}

/**
 * What this one result means: the tone's meaning, made more exact where the
 * registry or the unsure cause says more.
 */
export const getResultMeaning = (result: DomainResult): string => {
  const { tld } = splitDomain(result.domain)
  const tone = getResultTone(result)

  if (tone === 'free' && hasNoLookup(result)) {
    return `${LIKELY_FREE} The ${tld} registry offers no lookup, so the registrar gives the final answer at checkout.`
  }
  if (tone === 'unclear' && getUnsureCause(result) === 'no-answer') {
    return 'A DNS service did not answer for this domain. Check it again. This is as private as the first check.'
  }
  if (tone === 'unclear' && hasNoLookup(result)) {
    return `DNS cannot tell if this domain is free, and the ${tld} registry offers no lookup. A registrar can tell you, but it sees the domain when you ask.`
  }
  if (tone === 'expiring') {
    return result.rdapVerification?.phase === 'pending-delete'
      ? 'The registration of this domain ended, and the old owner can no longer get it back (pending delete). The registry normally deletes such a domain within days, and then anyone can register it. tiptil cannot tell the exact time, and other people can wait for the same domain.'
      : 'The registration of this domain ended, and the registry holds the domain for the old owner (redemption). Only the old owner can get it back now, usually for up to about 30 days. The domain is not about to become free. If the old owner does not want it, the registry deletes it later. tiptil cannot tell if or when this happens.'
  }
  if (tone === 'taken' && rdapStatusOf(result) === 'found') {
    return result.rdapVerification?.phase === 'on-hold'
      ? 'Someone registered this domain, but the registry or the registrar switched it off in DNS (on hold). It does not work now, but it is not free.'
      : 'The registry has a record of this domain, so someone registered it. DNS did not show this.'
  }
  return TONE_MEANING[tone]
}

export const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** What to say when a batch left a registry server alone after it failed. */
export const describeRegistryStop = (servers: number, notAsked: string[]) => {
  const endings = Array.from(new Set(notAsked.map(getDomainTld)))
  // Three names show which endings; a long list would hide the message.
  const listed = endings.length > 4 ? [...endings.slice(0, 3), `${endings.length - 3} more`] : endings
  const isOne = notAsked.length === 1
  return {
    title:
      servers > 1
        ? `${servers} registries did not answer, so tiptil stopped asking them.`
        : 'A registry did not answer, so tiptil stopped asking it.',
    body:
      `${servers > 1 ? 'They' : 'It'} may limit how many requests you can send. ` +
      `tiptil did not ask about ${notAsked.length} ${isOne ? 'domain' : 'domains'} (${joinNames(listed)}). ` +
      `${isOne ? 'Its result has' : 'Their results have'} not changed. Ask again later.`,
  }
}

// The DNS services that gave one of these answers, in the order tiptil asked.
const providersSaying = (result: DomainResult, ...outcomes: DnsOutcome[]) =>
  Array.from(new Set(result.evidence?.filter(item => outcomes.includes(item.outcome)).map(item => item.provider) ?? []))

const describeUnsure = (result: DomainResult): string => {
  if (getUnsureCause(result) === 'no-answer') {
    const silent = providersSaying(result, 'no-answer')
    return `${silent.length ? joinNames(silent) : 'A DNS service'} did not answer, so tiptil cannot decide.`
  }
  if (result.wildcardDetected) {
    return `${splitDomain(result.domain).tld} also answers for names that nobody registered (a wildcard), so DNS cannot tell if this one is free.`
  }
  if (providersSaying(result, 'server-failure').length) {
    return 'Its DNS servers give an error. Someone probably registered it, but DNS cannot prove it.'
  }
  if (providersSaying(result, 'no-such-name').length && providersSaying(result, 'exists', 'delegated').length) {
    return 'The DNS services gave different answers.'
  }
  return 'The DNS answers do not show if this domain is free.'
}

/**
 * Plain-language sentence with the deciding evidence for a result. It never
 * holds text from the owner or the registry; the page shows that separately.
 */
export const describeResult = (result: DomainResult): string => {
  const { tld } = splitDomain(result.domain)
  const tone = getResultTone(result)

  if (tone === 'free' || tone === 'unclear') {
    // The registry's silence changes nothing about the DNS answer.
    if (rdapStatusOf(result) === 'rate_limited') {
      return 'The registry got too many requests and did not answer. Ask again later.'
    }
    // A block looks the same as a lost connection to a browser.
    if (rdapStatusOf(result) === 'error') return 'The registry did not answer. It may limit requests. Ask again later.'
  }

  switch (tone) {
    case 'confirmed':
      return `The ${tld} registry has no record of this domain.`
    case 'free': {
      const names = providersSaying(result, 'no-such-name', 'not-delegated')
      const noRecord = `${names.length ? joinNames(names) : 'Public DNS'} ${names.length > 1 ? 'have' : 'has'} no record of this domain.`
      return hasNoLookup(result)
        ? `${noRecord} The ${tld} registry offers no lookup, so the registrar gives the final answer at checkout.`
        : noRecord
    }
    case 'unclear':
      return describeUnsure(result)
    case 'expiring':
      return result.rdapVerification?.phase === 'pending-delete'
        ? 'The old owner can no longer get it back. The registry normally deletes it within days.'
        : 'Its registration ended, but only the old owner can get it back now.'
    case 'forsale':
      return 'The owner says that it is for sale.'
    case 'parked':
      return 'It uses a parking service. It can be for sale.'
    case 'taken':
      if (rdapStatusOf(result) !== 'found') return 'Someone registered it. DNS has a record of it.'
      return result.rdapVerification?.phase === 'on-hold'
        ? 'It is registered, but switched off in DNS.'
        : 'The registry confirms that it is registered.'
    case 'reserved':
      return `The ${tld} registry has no record of it, but does not sell it.`
    case 'error':
    default:
      return result.errorMessage
        ? `The check failed: ${result.errorMessage}`
        : 'The check failed before it got an answer.'
  }
}

// --- The owner's for-sale notice ---------------------------------------------
// Anyone can put any text in their own DNS, so it is shown only as short plain
// text, and linked only when the address is of a kind that cannot run code.

const OFFER_SCHEMES = new Set(['https:', 'http:', 'mailto:', 'tel:'])
const MAX_NOTICE_LENGTH = 200
const MAX_PRICE_LENGTH = 40

const clip = (text: string | undefined, max = MAX_NOTICE_LENGTH) => {
  const trimmed = text?.trim() ?? ''
  return trimmed.length > max ? `${trimmed.slice(0, max).trimEnd()}…` : trimmed
}

const parseUrl = (href: string): URL | null => {
  try {
    return new URL(href)
  } catch {
    return null
  }
}

export interface ForSaleOffer {
  price?: string
  text?: string
  url?: string
}

/** The owner's notice, cut to size and with an unsafe link left out. */
export const getForSaleOffer = (result: DomainResult): ForSaleOffer | null => {
  if (getResultTone(result) !== 'forsale' || !result.forSale) return null
  const url = result.forSale.url ? parseUrl(result.forSale.url) : null
  return {
    price: clip(result.forSale.price, MAX_PRICE_LENGTH) || undefined,
    text: clip(result.forSale.text) || undefined,
    url: url && OFFER_SCHEMES.has(url.protocol) ? url.href : undefined,
  }
}

export interface ResultAction {
  // Names the site it opens, so that nobody lands in a shop by surprise.
  label: string
  href: string
  // What a click does, such as "Opens namecheap.com in a new tab."
  opens: string
  newTab: boolean
  rel: string
}

const LINK_REL = 'noopener noreferrer'
const SITE_NAMES: Record<string, string> = { 'namecheap.com': 'Namecheap', 'domainr.com': 'Domainr' }

const siteAction = (label: string, href: string): ResultAction => {
  const host = parseUrl(href)?.hostname.replace(/^www\./, '') || href
  const site = SITE_NAMES[host]
  return {
    label: site ? `${label} at ${site}` : label,
    href,
    opens: `Opens ${host} in a new tab.${site ? ` ${site} then sees this domain.` : ''}`,
    newTab: true,
    rel: LINK_REL,
  }
}

const offerAction = (href: string): ResultAction => {
  const url = parseUrl(href)
  const rel = `${LINK_REL} nofollow`
  if (url?.protocol === 'mailto:') {
    return { label: 'write to owner', href, opens: 'Opens your mail app.', newTab: false, rel }
  }
  if (url?.protocol === 'tel:') {
    return { label: 'call owner', href, opens: 'Starts a phone call.', newTab: false, rel }
  }
  return { ...siteAction('see offer', href), rel }
}

/** Where a free domain can be registered: straight at a shop that sells the ending, or through a list of them. */
export const getRegisterAction = (domain: string): ResultAction => {
  const href = generateLink(domain, DomainAvailabilityStatus.AVAILABLE)
  return siteAction(href.includes('namecheap.com') ? 'register' : 'find a registrar', href)
}

/** The page outside tiptil that takes the visitor further with this result. */
export const getResultAction = (result: DomainResult): ResultAction => {
  const lookupPage = generateLink(result.domain, DomainAvailabilityStatus.INDETERMINATE)

  switch (getResultTone(result)) {
    case 'free':
    case 'confirmed':
      return getRegisterAction(result.domain)
    case 'forsale': {
      const url = getForSaleOffer(result)?.url
      return url ? offerAction(url) : siteAction('owner info', lookupPage)
    }
    case 'taken':
      // Without nameservers there is no site to visit.
      return providersSaying(result, 'delegated').length
        ? siteAction('visit the site', result.link)
        : siteAction('owner info', lookupPage)
    case 'parked':
      return siteAction('owner info', lookupPage)
    default:
      return siteAction('look it up', lookupPage)
  }
}

export interface EvidenceFact {
  term: string
  detail: string
  emphasis?: 'good' | 'bad' | 'warn'
}

const OUTCOME_WORDS: Record<DnsOutcome, string> = {
  delegated: 'found its nameservers',
  exists: 'found the name',
  'not-delegated': 'found no nameservers for it',
  'no-such-name': 'no such domain',
  'server-failure': 'server failure',
  'other-error': 'error',
  'no-answer': 'no answer',
}
// An NS answer that shows neither nameservers nor "no such domain" proves
// nothing; only the DS answer comes from the registry's own zone.
const outcomeWords = ({ outcome, recordType }: DnsEvidence) =>
  outcome === 'exists' && recordType === 'NS' ? 'answered, but showed no nameservers' : OUTCOME_WORDS[outcome]
const TROUBLED_OUTCOMES = new Set<DnsOutcome>(['server-failure', 'other-error', 'no-answer'])

/** What each DNS service said, in the order asked: "Cloudflare: no such domain". */
export const summarizeEvidence = (result: DomainResult): string => {
  const byProvider = new Map<string, Set<string>>()
  result.evidence?.forEach(item => {
    if (!byProvider.has(item.provider)) byProvider.set(item.provider, new Set())
    byProvider.get(item.provider)!.add(outcomeWords(item))
  })
  return Array.from(byProvider, ([provider, words]) => `${provider}: ${Array.from(words).join(', then ')}`).join(' · ')
}

/** Who said what about the endings of one name, from the evidence of each answer. */
export const describeCheck = (results: DomainResult[]): string => {
  const [first = '', second = ''] = DNS_SERVICES
  const says = (provider: string, outcomes: DnsOutcome[]) => (result: DomainResult) =>
    result.evidence?.some(item => item.provider === provider && outcomes.includes(item.outcome)) ?? false

  const taken = results.filter(result => result.status === DomainAvailabilityStatus.REGISTERED)
  const foundByFirst = says(first, ['delegated', 'exists'])
  const foundBySecond = says(second, ['delegated', 'exists'])
  const held = taken.filter(foundByFirst).length
  const others = taken.filter(result => !foundByFirst(result))
  const heldBySecond = others.filter(foundBySecond).length
  const heldByRegistry = others.filter(
    result => !foundBySecond(result) && result.rdapVerification?.status === 'found',
  ).length
  const free = results.filter(result => isFreeTone(getResultTone(result)))
  const unknown = free.filter(says(second, ['no-such-name', 'not-delegated'])).length
  const confirmed = free.filter(result => getResultTone(result) === 'confirmed').length
  const which =
    unknown < free.length
      ? `${unknown} of the ${free.length} free ones`
      : `the ${unknown === 1 ? 'free one' : `${unknown} free ones`}`

  return [
    held ? `${first} found an owner for ${held} of ${results.length}.` : '',
    heldBySecond ? `${second} found one for ${heldBySecond}${held ? ' more' : ''}.` : '',
    unknown ? `${second} has no record of ${which} either.` : '',
    heldByRegistry ? `Only the registry knew the owner of ${heldByRegistry}.` : '',
    confirmed ? `The registry confirmed ${confirmed}.` : unknown ? 'Only the registry can be certain.' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** When the registration ends or ended, or null without a readable date. */
export const getExpiryDate = (result: DomainResult): Date | null => {
  const date = new Date(result.rdapVerification?.expiresAt ?? '')
  return Number.isNaN(date.getTime()) ? null : date
}

/** What the registry says about a name it does not sell, cut to size. */
export const getRegistryNote = (result: DomainResult): string =>
  getResultTone(result) === 'reserved' ? clip(result.rdapVerification?.reservedNote) : ''

const getRegistryFact = (result: DomainResult): EvidenceFact => {
  const term = 'Registry (RDAP)'
  const verification = result.rdapVerification

  switch (verification?.status) {
    case 'found':
      switch (verification.phase) {
        case 'redemption':
          return { term, detail: 'Record found: in redemption', emphasis: 'warn' }
        case 'pending-delete':
          return { term, detail: 'Record found: pending delete', emphasis: 'warn' }
        case 'on-hold':
          return { term, detail: 'Record found: registered, on hold', emphasis: 'bad' }
        default:
          return { term, detail: 'Record found: registered', emphasis: 'bad' }
      }
    case 'not_found':
      return getResultTone(result) === 'reserved'
        ? { term, detail: 'No record, but not for sale', emphasis: 'bad' }
        : { term, detail: 'No record: not registered', emphasis: 'good' }
    case 'unsupported':
      return { term, detail: 'No lookup offered for this ending', emphasis: 'warn' }
    case 'rate_limited':
      return { term, detail: 'No answer: too many requests. Ask again later', emphasis: 'warn' }
    case 'error':
      return { term, detail: 'No answer. Ask again later', emphasis: 'warn' }
    default:
      break
  }

  if (result.status === DomainAvailabilityStatus.REGISTERED) {
    return { term, detail: 'Not asked. DNS already shows that it is registered.' }
  }
  return { term, detail: hasNoLookup(result) ? 'No lookup offered for this ending' : 'Not asked yet' }
}

export const getEvidenceFacts = (result: DomainResult): EvidenceFact[] => {
  const facts: EvidenceFact[] = []
  const verification = result.rdapVerification

  if (result.evidence?.length) {
    facts.push({
      term: 'What DNS said',
      detail: summarizeEvidence(result),
      emphasis: result.evidence.some(item => TROUBLED_OUTCOMES.has(item.outcome)) ? 'warn' : undefined,
    })
  }

  const offer = getForSaleOffer(result)
  if (offer?.price) facts.push({ term: 'Price, from the owner', detail: offer.price })
  if (offer?.text) facts.push({ term: 'Text from the owner', detail: offer.text })
  if (offer?.url) facts.push({ term: 'Link from the owner', detail: offer.url })

  if (result.wildcardDetected !== undefined) {
    facts.push({
      term: 'Wildcard DNS',
      detail: result.wildcardDetected ? 'Found' : 'None',
      emphasis: result.wildcardDetected ? 'warn' : undefined,
    })
  }

  // Parking shows in the nameservers, so it says nothing about a name that
  // only the registry knows.
  if (result.status === DomainAvailabilityStatus.REGISTERED && verification?.status !== 'found') {
    facts.push({
      term: 'Parking',
      detail: result.isParkedByNs ? 'Parking nameservers' : 'Not found',
      emphasis: result.isParkedByNs ? 'warn' : undefined,
    })
  }

  if (result.dnssecValidated !== undefined) {
    facts.push({ term: 'Signed answer (DNSSEC)', detail: result.dnssecValidated ? 'Yes' : 'No' })
  }

  facts.push(getRegistryFact(result))

  const expiry = getExpiryDate(result)
  if (expiry) {
    const detail = expiry.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
    facts.push({
      term: 'Registration end date',
      detail: getResultTone(result) === 'expiring' ? `${detail}. This is not the day it becomes free.` : detail,
    })
  }
  const note = getRegistryNote(result)
  if (note) facts.push({ term: 'Text from the registry', detail: note })
  if (verification?.phase && verification.domainStatuses?.length) {
    facts.push({ term: 'Status at the registry', detail: clip(verification.domainStatuses.join(', ')) })
  }

  return facts
}

export interface LogLine {
  text: string
  sub: boolean
}

export const formatReasonLog = (result: DomainResult): LogLine[] =>
  result.confidenceReasons.map(reason => {
    const sub = /^\s*->/.test(reason)
    return { text: reason.replace(/^\s*->\s*/, ''), sub }
  })

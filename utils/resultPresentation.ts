import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { getThirdLevelOnlyZone, isKnownWildcardTld, resolveTld } from '~/composables/domain/tld'
import { popularTLDs, countryTLDs, customTLDs } from '~/utils/tlds'

// How a result reads to a person, independent of the checker's internal
// status names. 'confirmed' is DNS-available plus an RDAP "not found".
export type ResultTone = 'free' | 'confirmed' | 'unclear' | 'premium' | 'parked' | 'taken' | 'error'
export type BoardTone = ResultTone | 'pending' | 'skipped'
export type RdapSupportState = 'checking' | 'supported' | 'unsupported' | 'unknown'
export type TldGroupKey = 'popular' | 'country' | 'modern'

export interface BoardEntry {
  domain: string
  tld: string
  tone: BoardTone
  group?: TldGroupKey
}

export interface TldGroup {
  key: TldGroupKey
  label: string
  blurb: string
  tlds: string[]
}

export const TLD_GROUPS: TldGroup[] = [
  { key: 'popular', label: 'Popular', blurb: 'The endings most people try first.', tlds: popularTLDs },
  { key: 'country', label: 'Country', blurb: 'Country codes such as .de, .uk and .jp.', tlds: countryTLDs },
  { key: 'modern', label: 'Modern', blurb: 'Newer niche and brandable endings.', tlds: customTLDs },
]

const tldOrder = new Map<string, number>()
const tldGroupByTld = new Map<string, TldGroupKey>()
TLD_GROUPS.forEach(group => group.tlds.forEach(tld => {
  if (!tldOrder.has(tld)) tldOrder.set(tld, tldOrder.size)
  if (!tldGroupByTld.has(tld)) tldGroupByTld.set(tld, group.key)
}))

export const ALL_TLDS = Array.from(tldOrder.keys())

// Curated order (popular first, .com leading) rather than alphabetical, so the
// endings people care about most are always at the top.
export const compareTlds = (a: string, b: string) =>
  (tldOrder.get(a) ?? Number.MAX_SAFE_INTEGER) - (tldOrder.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b)

export const getTldGroupKey = (tld: string): TldGroupKey | undefined => tldGroupByTld.get(tld)

export const splitDomain = (domain: string): { label: string, tld: string } => {
  const resolved = resolveTld(domain)
  if (!resolved) return { label: domain, tld: '' }
  const tld = `.${resolved}`
  return { label: domain.slice(0, -tld.length), tld }
}

export const getDomainTld = (domain: string) => splitDomain(domain).tld

const isParked = (result: DomainResult) => result.isParkedByNs || result.isParkedByTxt

export const getResultTone = (result: DomainResult): ResultTone => {
  switch (result.status) {
    case DomainAvailabilityStatus.AVAILABLE:
      return result.rdapVerification?.status === 'not_found' ? 'confirmed' : 'free'
    case DomainAvailabilityStatus.REGISTERED:
      return isParked(result) && result.rdapVerification?.status !== 'found' ? 'parked' : 'taken'
    case DomainAvailabilityStatus.PREMIUM:
      return 'premium'
    case DomainAvailabilityStatus.ERROR:
      return 'error'
    case DomainAvailabilityStatus.INDETERMINATE:
    default:
      return 'unclear'
  }
}

// Lowercase on purpose: status words are set as quiet italic asides.
export const TONE_LABELS: Record<BoardTone, string> = {
  free: 'likely free',
  confirmed: 'confirmed free',
  unclear: 'unsure',
  premium: 'premium',
  parked: 'parked',
  taken: 'taken',
  error: 'lookup failed',
  pending: 'checking',
  skipped: 'not checked',
}

// One-line explanations for the legend and first-run guide.
export const TONE_HINTS: Record<ResultTone, string> = {
  free: 'Neither resolver has a record of it.',
  confirmed: 'The registry has no record of it either.',
  unclear: 'DNS gave no trustworthy answer. Ask a registrar.',
  premium: 'Probably available, at a higher price.',
  parked: 'Owned but unused. Often for sale.',
  taken: 'Owned and in use.',
  error: 'The check failed. Try again.',
}

// What the tone means in practice, shown when the evidence panel opens.
export const TONE_MEANING: Record<ResultTone, string> = {
  free: "DNS strongly suggests nobody has registered this name. DNS can't prove it, so the registrar has the final word at checkout.",
  confirmed: "The registry itself has no record of this name, so you can very likely register it. Reserved or premium names can still surface at checkout.",
  unclear: "DNS couldn't give a trustworthy answer for this name. Check with a registrar before counting on it.",
  premium: 'The name may be available, but at a premium price set by the registry or a reseller.',
  parked: 'Someone owns this name and is parking it. Parked names are often for sale, usually for more than a new registration.',
  taken: 'Someone owns this name and has it set up in DNS.',
  error: 'The check failed before it reached a decision. Running the search again usually fixes this.',
}

const joinNames = (names: string[]) => {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// Sorted so the sentence doesn't flip with each domain's primary resolver.
const providerNames = (result: DomainResult) =>
  (result.providerStatuses ?? []).map(provider => provider.name).sort()

const failedProviderNames = (result: DomainResult) =>
  (result.providerStatuses ?? []).filter(provider => !provider.ok).map(provider => provider.name).sort()

/**
 * True when a row's reason would just repeat its group's explanation (a clean
 * DNS "free", an ordinary "taken"). Such rows skip the sentence; the group
 * header and the evidence panel still carry it.
 */
export const isRoutineResult = (result: DomainResult, rdapSupport: RdapSupportState = 'unknown') => {
  const tone = getResultTone(result)
  if (tone === 'free') return rdapSupport !== 'unsupported' && failedProviderNames(result).length === 0
  if (tone === 'taken') return result.rdapVerification?.status !== 'found'
  return false
}

const hasReason = (result: DomainResult, fragment: string) =>
  result.confidenceReasons.some(reason => reason.includes(fragment))

/**
 * Plain-language sentence explaining the deciding evidence for a result.
 * Mirrors the checker's own ordering: RDAP outcome first, then DNS policy
 * cases, then resolver agreement.
 */
export const describeResult = (result: DomainResult, rdapSupport: RdapSupportState = 'unknown'): string => {
  const { label, tld } = splitDomain(result.domain)
  const rdap = result.rdapVerification?.status
  const tone = getResultTone(result)

  switch (tone) {
    case 'confirmed':
      return `The ${tld} registry has no record of this name.`
    case 'free': {
      const names = providerNames(result)
      const who = names.length > 1 ? `${joinNames(names)} both report` : 'Public DNS reports'
      if (rdapSupport === 'unsupported') {
        return `${who} no such name. The ${tld} registry offers no lookup, so confirm at checkout.`
      }
      return `${who} no such name, and a second check agreed.`
    }
    case 'taken':
      if (rdap === 'found') return 'The registry confirms it is registered.'
      return 'Registered and set up in DNS.'
    case 'parked':
      return result.isParkedByNs
        ? 'Sits on a parking service. The owner may sell it.'
        : 'Has a parking or for-sale notice. The owner may sell it.'
    case 'premium':
      return 'Flagged as premium or for sale. Expect a higher price.'
    case 'error':
      return result.errorMessage ? `The lookup failed: ${result.errorMessage}` : 'The lookup failed before it reached a decision.'
    case 'unclear':
    default:
      break
  }

  if (rdap === 'rate_limited') return 'The registry is rate-limiting lookups. Try again in a minute.'
  if (rdap === 'error') return 'The registry lookup failed. You can retry it.'
  if (rdap === 'unsupported') return `DNS looked free, but the ${tld} registry offers no lookup to confirm it.`

  const zone = getThirdLevelOnlyZone(result.domain)
  if (zone || hasReason(result, 'only sells third-level names')) {
    return zone
      ? `The ${tld} registry sells names like ${label}.${zone}, not ${result.domain}.`
      : `The ${tld} registry doesn't sell names at this level.`
  }

  if (result.wildcardDetected) {
    return `Every name under ${tld} answers in DNS (a wildcard), so DNS can't tell whether it's free.`
  }

  const failed = failedProviderNames(result)
  if (failed.length > 0) {
    return `${joinNames(failed)} didn't answer, so there wasn't enough agreement to decide.`
  }

  if (isKnownWildcardTld(tld.slice(1))) {
    return `DNS answers for ${tld} are often misleading.`
  }

  return 'The resolvers gave mixed or incomplete answers.'
}

export interface ResultAction {
  label: string
  href: string
  host: string
  emphasis: 'primary' | 'secondary' | 'quiet'
}

const hostOf = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return href
  }
}

export const getResultAction = (result: DomainResult): ResultAction => {
  const tone = getResultTone(result)

  const make = (label: string, href: string, emphasis: ResultAction['emphasis']): ResultAction =>
    ({ label, href, host: hostOf(href), emphasis })

  switch (tone) {
    case 'free':
    case 'confirmed':
      return make('register', result.link, 'primary')
    case 'premium':
      return make('see price', result.link, 'secondary')
    case 'parked':
      return make('owner info', `https://domainr.com/${result.domain}`, 'quiet')
    case 'taken':
      return make('visit', result.link, 'quiet')
    case 'unclear':
    case 'error':
    default:
      return make('ask a registrar', result.link, 'secondary')
  }
}

export interface EvidenceFact {
  term: string
  detail: string
  emphasis?: 'good' | 'bad' | 'warn'
}

const RDAP_FACT: Record<string, EvidenceFact> = {
  found: { term: 'Registry (RDAP)', detail: 'Record found: registered', emphasis: 'bad' },
  not_found: { term: 'Registry (RDAP)', detail: 'No record: not registered', emphasis: 'good' },
  unsupported: { term: 'Registry (RDAP)', detail: 'No lookup offered for this ending', emphasis: 'warn' },
  rate_limited: { term: 'Registry (RDAP)', detail: 'Rate-limited. Retry later', emphasis: 'warn' },
  error: { term: 'Registry (RDAP)', detail: 'Lookup failed. Retry', emphasis: 'warn' },
}

export const getEvidenceFacts = (result: DomainResult, rdapSupport: RdapSupportState = 'unknown'): EvidenceFact[] => {
  const facts: EvidenceFact[] = []

  if (result.providerStatuses?.length) {
    facts.push({
      term: 'Resolvers',
      detail: result.providerStatuses
        .map(provider => `${provider.name} ${provider.ok ? 'answered' : 'failed'}`)
        .sort()
        .join(' · '),
      emphasis: result.providerStatuses.some(provider => !provider.ok) ? 'warn' : undefined,
    })
  }

  facts.push({
    term: 'Wildcard DNS',
    detail: result.wildcardDetected === undefined
      ? 'Not tested (only free-looking names are)'
      : result.wildcardDetected ? 'Detected' : 'None',
    emphasis: result.wildcardDetected ? 'warn' : undefined,
  })

  facts.push({
    term: 'Parking',
    detail: result.isParkedByNs && result.isParkedByTxt
      ? 'Parking nameservers and TXT notice'
      : result.isParkedByNs ? 'Parking nameservers' : result.isParkedByTxt ? 'Parking TXT notice' : 'Not detected',
    emphasis: isParked(result) ? 'warn' : undefined,
  })

  facts.push({ term: 'DNSSEC', detail: result.dnssecValidated ? 'Validated' : 'Not validated' })

  const rdapStatus = result.rdapVerification?.status
  if (rdapStatus && RDAP_FACT[rdapStatus]) {
    facts.push(RDAP_FACT[rdapStatus])
  } else {
    const detail = {
      checking: 'Checking whether a lookup exists…',
      supported: 'Not asked yet',
      unsupported: 'No lookup offered for this ending',
      unknown: 'Not asked',
    }[rdapSupport]
    facts.push({ term: 'Registry (RDAP)', detail })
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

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
const OTHER_GROUP_LETTER = 'D'

export const getGroupLetter = (group?: TldGroupKey) => (group ? GROUP_LETTERS[group] : OTHER_GROUP_LETTER)

// Codes like "A-01" number each ending within its group, in board order.
export const getEndingCodes = (entries: BoardEntry[]) => {
  const counters = new Map<string, number>()
  const codes = new Map<string, string>()

  entries.forEach(entry => {
    const letter = getGroupLetter(entry.group)
    const next = (counters.get(letter) ?? 0) + 1
    counters.set(letter, next)
    codes.set(entry.domain, `${letter}-${String(next).padStart(2, '0')}`)
  })

  return codes
}

export const splitDomain = (domain: string): { label: string; tld: string } => {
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

/**
 * Why an "unsure" (or failed) result is unsure, so the page can offer the
 * most private next step that fits:
 * - no-answer: a resolver did not answer; checking again costs no privacy.
 * - not-sold-here: the registry sells only names one level down (lumen.br
 *   cannot be bought; lumen.com.br can), so the name is not for sale at all.
 * - cannot-tell: DNS gave answers but they do not decide it; only a
 *   registrar or the registry can.
 * Rules apply in this order; the first match wins.
 */
export type UnsureCause = 'no-answer' | 'not-sold-here' | 'cannot-tell'

export const getUnsureCause = (result: DomainResult): UnsureCause => {
  if (result.rdapVerification) return 'cannot-tell'
  if (
    getThirdLevelOnlyZone(result.domain) ||
    result.confidenceReasons.some(reason => reason.includes('only sells third-level names'))
  )
    return 'not-sold-here'
  if (result.wildcardDetected) return 'cannot-tell'
  if (getResultTone(result) === 'error' || result.providerStatuses?.some(provider => !provider.ok)) return 'no-answer'
  return 'cannot-tell'
}

// Plain lowercase words; the catalog sets them as condensed caps in CSS.
export const TONE_LABELS: Record<BoardTone, string> = {
  free: 'likely free',
  confirmed: 'confirmed free',
  unclear: 'unsure',
  premium: 'premium',
  parked: 'parked',
  taken: 'taken',
  error: 'check failed',
  pending: 'checking',
  skipped: 'not checked',
}

// One-line explanations for the legend and first-run guide.
export const TONE_HINTS: Record<ResultTone, string> = {
  free: 'Public DNS has no record of it.',
  confirmed: 'The registry has no record of it either.',
  unclear: 'DNS gave no reliable answer. Ask a registrar.',
  premium: 'It is probably free, but it costs more.',
  parked: 'Someone registered it but does not use it. It is often for sale.',
  taken: 'Someone registered it and uses it.',
  error: 'The check failed. Try again.',
}

// What the tone means in practice, shown when the evidence panel opens.
export const TONE_MEANING: Record<ResultTone, string> = {
  free: 'DNS shows that this domain is very likely not registered. But DNS cannot prove it. The registrar gives the final answer when you buy the domain.',
  confirmed:
    'The registry has no record of this domain, so you can very likely register it. But at checkout, the registrar can still show that the domain is reserved or premium.',
  unclear:
    'DNS did not give a reliable answer for this domain. Ask a registrar if the domain is free. The registrar will see the domain when you ask.',
  premium:
    'The domain is probably free, but it costs more than a normal domain. The registry or a reseller sets this price.',
  parked:
    'Someone registered this domain but uses it only for a parking page, a placeholder page that often shows ads. Parked domains are often for sale, usually for more than the price of a new domain.',
  taken: 'Someone registered this domain and set it up in DNS.',
  error: 'The check failed before it got an answer. If you run the check again, it usually works.',
}

/**
 * What the tone means, with unsure rows split by cause so the panel says
 * what actually happened rather than one catch-all sentence.
 */
export const getResultMeaning = (result: DomainResult): string => {
  const tone = getResultTone(result)
  if (tone !== 'unclear') return TONE_MEANING[tone]
  const cause = getUnsureCause(result)
  if (cause === 'no-answer') return 'The DNS services did not answer. Check this domain again.'
  if (cause === 'not-sold-here') {
    const { label, tld } = splitDomain(result.domain)
    const zone = getThirdLevelOnlyZone(result.domain)
    return zone
      ? `The ${tld} registry does not sell this name. It sells names such as ${label}.${zone}.`
      : `The ${tld} registry does not sell names directly under ${tld}.`
  }
  return TONE_MEANING.unclear
}

/** The real name a third-level-only registry sells, such as "lumen.com.br". */
export const getSoldAsName = (result: DomainResult): string | null => {
  if (getResultTone(result) !== 'unclear' || getUnsureCause(result) !== 'not-sold-here') return null
  const zone = getThirdLevelOnlyZone(result.domain)
  return zone ? `${splitDomain(result.domain).label}.${zone}` : null
}

const joinNames = (names: string[]) => {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// Sorted so the sentence doesn't flip with each domain's primary resolver.
const providerNames = (result: DomainResult) => (result.providerStatuses ?? []).map(provider => provider.name).sort()

const failedProviderNames = (result: DomainResult) =>
  (result.providerStatuses ?? [])
    .filter(provider => !provider.ok)
    .map(provider => provider.name)
    .sort()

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
      return `The ${tld} registry has no record of this domain.`
    case 'free': {
      const names = providerNames(result)
      const who = names.length > 1 ? `${joinNames(names)} have` : 'Public DNS has'
      if (rdapSupport === 'unsupported') {
        return `${who} no record of this domain. The ${tld} registry offers no lookup, so the registrar gives the final answer at checkout.`
      }
      return `${who} no record of this domain. A second check gave the same answer.`
    }
    case 'taken':
      if (rdap === 'found') return 'The registry confirms that it is registered.'
      return 'Someone registered it and set it up in DNS.'
    case 'parked':
      return result.isParkedByNs
        ? 'It uses a parking service. It can be for sale.'
        : 'It has a parking or for-sale notice in DNS. It can be for sale.'
    case 'premium':
      return 'Its DNS records mark it as premium or for sale. The price is higher than normal.'
    case 'error':
      return result.errorMessage
        ? `The check failed: ${result.errorMessage}`
        : 'The check failed before it got an answer.'
    case 'unclear':
    default:
      break
  }

  if (rdap === 'rate_limited')
    return 'The registry got too many requests and refused the lookup. Ask again in a minute.'
  if (rdap === 'error') return 'The registry lookup failed. Ask again.'
  if (rdap === 'unsupported')
    return `DNS showed the domain as free, but the ${tld} registry offers no lookup to confirm it.`

  const zone = getThirdLevelOnlyZone(result.domain)
  if (zone || hasReason(result, 'only sells third-level names')) {
    return zone
      ? `The ${tld} registry sells domains like ${label}.${zone}, not ${result.domain}.`
      : `The ${tld} registry does not sell domains directly under ${tld}.`
  }

  if (result.wildcardDetected) {
    return `Every domain under ${tld} gets a DNS answer (a wildcard), so DNS cannot tell if this domain is free.`
  }

  const failed = failedProviderNames(result)
  if (failed.length > 0) {
    return `${joinNames(failed)} did not answer, so tiptil did not get enough answers to decide.`
  }

  if (isKnownWildcardTld(tld.slice(1))) {
    return `DNS answers for ${tld} are often not reliable.`
  }

  return 'The DNS services gave different or incomplete answers.'
}

export interface ResultAction {
  label: string
  href: string
  host: string
  emphasis: 'primary' | 'secondary' | 'quiet'
  // A caption link instead of a boxed button.
  quiet?: boolean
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

  const make = (label: string, href: string, emphasis: ResultAction['emphasis']): ResultAction => ({
    label,
    href,
    host: hostOf(href),
    emphasis,
  })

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
    default: {
      // When a registrar cannot settle it (no answer, or a name the registry
      // does not sell), the link is a quiet caption, not a call to act.
      const cause = getUnsureCause(result)
      if (cause === 'no-answer' || cause === 'not-sold-here') {
        return { ...make('ask a registrar', result.link, 'quiet'), quiet: true }
      }
      return make('ask a registrar', result.link, 'secondary')
    }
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
  rate_limited: { term: 'Registry (RDAP)', detail: 'Too many requests. Ask again later', emphasis: 'warn' },
  error: { term: 'Registry (RDAP)', detail: 'Lookup failed. Ask again', emphasis: 'warn' },
}

export interface ResolverAnswer {
  name: string
  summary: string
  ok: boolean
}

const LOG_LINE = /^Provider (.+?)(?: \(Primary\))? \([A-Z]+\): (.*)$/

/**
 * Reads what each resolver said from the checker's log lines, such as
 * "Provider Google (Primary) (SOA): Non-Existent Domain" or
 * "Provider Cloudflare (NS): Error - timeout". Returns an empty list when no
 * line matches, so a wording change falls back to the plain answered/did not
 * answer text.
 */
export const parseResolverAnswers = (reasons: string[]): ResolverAnswer[] => {
  const byName = new Map<string, string[]>()
  reasons.forEach(reason => {
    const match = LOG_LINE.exec(reason)
    const [, name, answer] = match ?? []
    if (!name || answer === undefined) return
    const list = byName.get(name) ?? []
    list.push(answer)
    byName.set(name, list)
  })

  return Array.from(byName.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, texts]): ResolverAnswer => {
      const errors = texts.filter(text => text.startsWith('Error - '))
      const statuses = texts.filter(text => !text.startsWith('Error - '))
      const has = (fragment: string) => statuses.some(text => text.startsWith(fragment))

      if (has('No Error')) return { name, summary: 'found the name', ok: true }
      if (has('Non-Existent Domain')) return { name, summary: 'no such domain', ok: true }
      if (has('Server Failure')) return { name, summary: 'server failure', ok: false }
      if (statuses.length > 0) return { name, summary: 'gave an unusual answer', ok: false }
      const timedOut = errors.some(text => /time(d)?[ -]?out|abort/i.test(text))
      return { name, summary: timedOut ? 'no answer (timed out)' : 'no answer', ok: false }
    })
}

export const getEvidenceFacts = (result: DomainResult, rdapSupport: RdapSupportState = 'unknown'): EvidenceFact[] => {
  const facts: EvidenceFact[] = []
  const tone = getResultTone(result)

  const answers = parseResolverAnswers(result.confidenceReasons)
  if (answers.length) {
    facts.push({
      term: 'What DNS said',
      detail: answers.map(answer => `${answer.name}: ${answer.summary}`).join(' · '),
      emphasis: answers.some(answer => !answer.ok) ? 'warn' : undefined,
    })
  } else if (result.providerStatuses?.length) {
    facts.push({
      term: 'DNS services',
      detail: result.providerStatuses
        .map(provider => `${provider.name} ${provider.ok ? 'answered' : 'did not answer'}`)
        .sort()
        .join(' · '),
      emphasis: result.providerStatuses.some(provider => !provider.ok) ? 'warn' : undefined,
    })
  }

  if (result.wildcardDetected !== undefined) {
    facts.push({
      term: 'Wildcard DNS',
      detail: result.wildcardDetected ? 'Found' : 'None',
      emphasis: result.wildcardDetected ? 'warn' : undefined,
    })
  }

  if (tone === 'taken' || tone === 'parked' || tone === 'premium') {
    facts.push({
      term: 'Parking',
      detail:
        result.isParkedByNs && result.isParkedByTxt
          ? 'Parking nameservers and TXT notice'
          : result.isParkedByNs
            ? 'Parking nameservers'
            : result.isParkedByTxt
              ? 'Parking TXT notice'
              : 'Not found',
      emphasis: isParked(result) ? 'warn' : undefined,
    })
  }

  facts.push({ term: 'Signed answer (DNSSEC)', detail: result.dnssecValidated ? 'Yes' : 'No' })

  const rdapStatus = result.rdapVerification?.status
  if (rdapStatus && RDAP_FACT[rdapStatus]) {
    facts.push(RDAP_FACT[rdapStatus])
  } else if (result.status !== DomainAvailabilityStatus.AVAILABLE) {
    facts.push({
      term: 'Registry (RDAP)',
      detail: 'Not asked. tiptil asks the registry only about names that look free.',
    })
  } else {
    const detail = {
      checking: 'Finding out if the registry offers a lookup…',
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

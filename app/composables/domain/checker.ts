import { DNS_QUERY_RETRIES, FOR_SALE_TIMEOUT_MS } from '~/config/appConfig'
import {
  DNS_RECORD_TYPE_A,
  DNS_RECORD_TYPE_DS,
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_MESSAGES,
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
} from './constants'
import { handleError, queryProvider, type DohProvider } from './dns'
import { getForSaleName, parseForSaleNotice } from './analysis/forSale'
import {
  decideStatus,
  getOwnRecords,
  isAgreedUndelegated,
  provesExistence,
  readAnswer,
  toEvidence,
  type NameAnswer,
} from './analysis/interpretation'
import { isParkingNameserver } from './analysis/parking'
import { generateLink } from './utils'
import { getThirdLevelOnlyZone, resolveTld } from './tld'
import {
  CheckStage,
  DomainAvailabilityStatus,
  type DnsEvidence,
  type DomainResult,
  type ForSaleNotice,
  type ProgressState,
  type ProviderQueryResult,
  type ProviderStatus,
} from './types'

/** What one resolver says about a random name that nobody registered. */
export interface WildcardTest {
  randomName: string
  // Undefined when the resolver gave no usable answer.
  wildcard?: boolean
  result: ProviderQueryResult
}

/** Wildcard tests of one run, by resolver and suffix. */
export type WildcardTests = Map<string, Promise<WildcardTest>>

const RECORD_TYPES = { NS: DNS_RECORD_TYPE_NS, DS: DNS_RECORD_TYPE_DS }

const describeResult = (result: ProviderQueryResult): string => {
  if (result.status === 'rejected') return `Error - ${result.errorMessage}`
  return DNS_STATUS_MESSAGES[result.value.Status] ?? `Unknown Status ${result.value.Status}`
}

const describeAnswer = ({ outcome, recordType, signed }: NameAnswer): string[] => {
  const lines: string[] = []
  if (signed) lines.push(' -> DNSSEC validated (AD flag).')
  if (outcome === 'delegated') lines.push(' -> Found NS records for this name.')
  if (outcome === 'not-delegated')
    lines.push(` -> No ${recordType} records for this name, but no "does not exist" either.`)
  if (outcome === 'exists') {
    lines.push(
      recordType === 'DS'
        ? ' -> Found DS records for this name.'
        : " -> No NS records for this name, and the answer is not from the registry's zone.",
    )
  }
  return lines
}

const createRandomLabel = (): string =>
  `x${Array.from({ length: 2 }, () => Math.random().toString(36).slice(2, 10)).join('')}`

const testWildcard = async (suffix: string, provider: DohProvider, signal?: AbortSignal): Promise<WildcardTest> => {
  const randomName = `${createRandomLabel()}.${suffix}`
  const result = await queryProvider(provider, randomName, DNS_RECORD_TYPE_NS, { signal })
  const status = result.status === 'fulfilled' ? result.value.Status : undefined
  const wildcard = status === DNS_STATUS_NXDOMAIN ? false : status === DNS_STATUS_NOERROR ? true : undefined
  return { randomName, wildcard, result }
}

// Undefined when the resolver gave no usable answer, empty when it says that
// the name has no address.
const readAddresses = (result: ProviderQueryResult): string | undefined => {
  if (result.status !== 'fulfilled' || result.value.Status !== DNS_STATUS_NOERROR) return undefined
  const addresses = (result.value.Answer ?? []).filter(record => record.type === DNS_RECORD_TYPE_A)
  return Array.from(new Set(addresses.map(record => record.data)))
    .sort()
    .join(', ')
}

/**
 * Checks one domain. The first resolver is asked for NS records, which settles
 * every working registered name in one query. Anything else goes to the second
 * resolver as a DS query: the registry's own zone answers DS, so a name with
 * broken nameservers cannot hide. An unclear answer leads to the question that
 * the resolver has not had yet. analysis/interpretation.ts decides what the
 * answers mean.
 *
 * @param domain The domain to check
 * @param providers DNS over HTTPS resolvers in order; the first two are used
 * @param abortSignal Optional signal to abort the check; aborting rejects
 * @param updateProgress Optional callback to update progress
 * @param wildcardTests Shared between the domains of one run, so that each
 * suffix is tested once
 */
export default async function checkDomainAvailability(
  domain: string,
  providers: DohProvider[],
  abortSignal?: AbortSignal,
  updateProgress?: (state: ProgressState) => void,
  wildcardTests: WildcardTests = new Map(),
): Promise<DomainResult> {
  const startTime = performance.now()
  domain = domain.toLowerCase()
  const [first, second] = providers
  if (!first) {
    throw new Error('No DNS providers configured')
  }

  // Longest-suffix match so multi-label suffixes like .co.uk are recognized
  // rather than reduced to .uk.
  const suffix = resolveTld(domain) ?? domain
  const thirdLevelOnlyZone = getThirdLevelOnlyZone(domain)

  const log: string[] = []
  const answers: NameAnswer[] = []
  const providerStatuses = new Map<string, ProviderStatus>()
  let queryCount = 0
  let isParkedByNs = false
  let wildcard: boolean | undefined
  let sharesWildcardAddress: boolean | undefined
  let testFailed = false

  const updateProgressState = (stage: CheckStage, percentage: number, detailedMessage: string) => {
    updateProgress?.({
      percentage,
      stage,
      domainsProcessed: 0, // These will be overridden by caller if part of a batch
      totalDomains: 1, // These will be overridden by caller if part of a batch
      detailedMessage,
    })
  }

  const throwIfAborted = () => {
    if (abortSignal?.aborted) throw new Error('Operation aborted')
  }

  const recordProviderHealth = (result: ProviderQueryResult) => {
    const status = providerStatuses.get(result.provider) ?? { name: result.provider, ok: true }
    if (result.status === 'rejected') {
      status.ok = false
      status.errorMessage ??= result.errorMessage
    }
    providerStatuses.set(result.provider, status)
  }

  const query = async (provider: DohProvider, name: string, recordType: number): Promise<ProviderQueryResult> => {
    // After the first failure for this name, the next question is the retry.
    // Otherwise a blocked resolver would hold up the whole list.
    const hasFailure = Array.from(providerStatuses.values()).some(status => !status.ok)
    const maxRetries = hasFailure ? 0 : DNS_QUERY_RETRIES
    queryCount++
    const result = await queryProvider(provider, name, recordType, { signal: abortSignal, maxRetries })
    throwIfAborted()
    recordProviderHealth(result)
    return result
  }

  const ask = async (provider: DohProvider, recordType: DnsEvidence['recordType']): Promise<NameAnswer> => {
    const result = await query(provider, domain, RECORD_TYPES[recordType])
    const answer = readAnswer(result, recordType, domain, suffix)
    answers.push(answer)

    const comment = result.status === 'fulfilled' && answer.detail ? ` (${answer.detail})` : ''
    log.push(
      `Provider ${provider.name} (${recordType}): ${describeResult(result)}${comment}`,
      ...describeAnswer(answer),
    )

    if (answer.outcome === 'delegated' && result.status === 'fulfilled') {
      const parking = getOwnRecords(result.value, domain, DNS_RECORD_TYPE_NS).find(isParkingNameserver)
      if (parking) {
        isParkedByNs = true
        log.push(` -> Found parking nameserver: ${parking}`)
      }
    }
    return answer
  }

  // Tests the ending on the resolver whose answer needs it. A failed test is
  // forgotten, so the next name tries again.
  const testEnding = async (provider: DohProvider): Promise<WildcardTest> => {
    updateProgressState(CheckStage.WILDCARD_CHECK, 75, `Testing whether .${suffix} answers for every name...`)
    const key = `${provider.name} ${suffix}`
    let test = wildcardTests.get(key)
    if (!test) {
      queryCount++
      test = testWildcard(suffix, provider, abortSignal)
      wildcardTests.set(key, test)
    }
    const outcome = await test
    throwIfAborted()
    recordProviderHealth(outcome.result)

    if (outcome.wildcard === undefined) wildcardTests.delete(key)
    if (outcome.result.status === 'rejected') testFailed = true
    wildcard = outcome.wildcard

    const meaning =
      outcome.wildcard === undefined
        ? 'The test gave no result.'
        : outcome.wildcard
          ? 'This ending answers for names nobody registered.'
          : 'This ending does not answer for names nobody registered.'
    log.push(`Wildcard test for .${suffix} with a random name at ${provider.name}: ${describeResult(outcome.result)}`)
    log.push(` -> ${meaning}`)
    return outcome
  }

  // Compares the name with a random one. Both resolvers are asked about the
  // name, because one of them can still have an answer from before it was
  // registered. One usable answer is enough: Cloudflare often refuses addresses
  // under .ph (missing signatures).
  const compareAddresses = async (resolvers: DohProvider[], randomName: string) => {
    let hasFailure = false
    const findAddresses = async (provider: DohProvider, name: string) => {
      const result = await query(provider, name, DNS_RECORD_TYPE_A)
      hasFailure ||= result.status === 'rejected'
      return readAddresses(result)
    }
    const findRandomAddresses = async () => {
      for (const provider of resolvers) {
        const addresses = await findAddresses(provider, randomName)
        if (addresses) return addresses
      }
      return ''
    }

    const [random, ...all] = await Promise.all([
      findRandomAddresses(),
      ...resolvers.map(provider => findAddresses(provider, domain)),
    ])
    const own = all.filter(addresses => addresses !== undefined)
    const shown = Array.from(new Set(own.map(addresses => addresses || 'none'))).join(' or ')
    log.push(`Address test: ${domain} has ${shown || 'no usable answer'}, a random name has ${random || 'none'}.`)

    if (random && own.length > 0) sharesWildcardAddress = own.every(addresses => addresses === random)
    else testFailed ||= hasFailure
  }

  // On a wildcard ending only NS answers count, and both resolvers must agree.
  const examineWildcardName = async (lead: DohProvider, other: DohProvider, randomName: string) => {
    for (const provider of [lead, other]) {
      const wasAsked = answers.some(answer => answer.provider === provider.name && answer.recordType === 'NS')
      if (!wasAsked) await ask(provider, 'NS')
    }
    if (isAgreedUndelegated(answers)) await compareAddresses([other, lead], randomName)
  }

  // A question is a waste when the resolver has answered it, has already said
  // that the name does not exist, or did not even answer DS. DS needs only the
  // registry's servers, so that failure is not the fault of the name.
  const isWorthAsking = (provider: DohProvider, recordType: DnsEvidence['recordType']): boolean =>
    !answers.some(
      answer =>
        answer.provider === provider.name &&
        (answer.recordType === recordType ||
          answer.outcome === 'no-such-name' ||
          (answer.recordType === 'DS' && answer.outcome === 'no-answer')),
    )

  // Asks NS and DS in turn until an answer settles the name, or until both
  // resolvers have said "no such name" or have nothing left to say.
  const collectAnswers = async () => {
    updateProgressState(CheckStage.PRIMARY_QUERY, 25, `Asking ${first.name} about ${domain}...`)
    let answer = await ask(first, 'NS')
    const isFirstSilent = answer.outcome === 'no-answer'
    const lead = isFirstSilent && second ? second : first
    const other = isFirstSilent && second ? first : second

    const questions: Array<{ provider: DohProvider; recordType: DnsEvidence['recordType'] }> = [
      { provider: lead, recordType: 'NS' },
      ...(other ? [{ provider: other, recordType: 'DS' as const }] : []),
      { provider: lead, recordType: 'DS' },
      ...(other ? [{ provider: other, recordType: 'NS' as const }] : []),
    ]

    // The registry does not sell a name directly under a third-level-only
    // ending, so there a second "no such name" changes nothing.
    const isSettled = () =>
      provesExistence(answer, undefined) ||
      answer.outcome === 'not-delegated' ||
      (answer.outcome === 'no-such-name' && thirdLevelOnlyZone !== null)

    while (!isSettled()) {
      const next = questions.find(({ provider, recordType }) => isWorthAsking(provider, recordType))
      if (!next) return
      updateProgressState(CheckStage.CONFIRMATION_QUERY, 60, `Asking ${next.provider.name} about ${domain}...`)
      answer = await ask(next.provider, next.recordType)
    }

    if (answer.outcome === 'not-delegated') {
      const test = await testEnding(answer.provider === lead.name || !other ? lead : other)
      if (test.wildcard && other) await examineWildcardName(lead, other, test.randomName)
    }
  }

  // The record sits on the name's own nameservers, so it is only worth asking
  // where they just answered.
  const findForSaleNotice = async (): Promise<ForSaleNotice | undefined> => {
    const source = answers.find(
      answer => answer.recordType === 'NS' && (answer.outcome === 'delegated' || answer.outcome === 'exists'),
    )
    const provider = providers.find(candidate => candidate.name === source?.provider)
    if (!provider) return undefined

    queryCount++
    const result = await queryProvider(provider, getForSaleName(domain), DNS_RECORD_TYPE_TXT, {
      signal: abortSignal,
      timeoutMs: FOR_SALE_TIMEOUT_MS,
      maxRetries: 0,
    })
    throwIfAborted()
    const notice = result.status === 'fulfilled' ? parseForSaleNotice(result.value, domain) : undefined
    if (notice) log.push('The owner published a for-sale record (_for-sale TXT).')
    return notice
  }

  try {
    throwIfAborted()
    await collectAnswers()

    updateProgressState(CheckStage.ANALYZING, 90, `Analyzing DNS answers for ${domain}...`)
    const verdict = decideStatus({
      domain,
      answers,
      wildcard,
      sharesWildcardAddress,
      testFailed,
      thirdLevelOnlyZone,
    })
    log.push(verdict.reason)

    const forSale = verdict.status === DomainAvailabilityStatus.REGISTERED ? await findForSaleNotice() : undefined
    log.push(`Checked in ${(performance.now() - startTime).toFixed(0)}ms with ${queryCount} DNS queries.`)

    updateProgressState(CheckStage.COMPLETE, 100, `Check complete for ${domain}`)
    return {
      domain,
      status: verdict.status,
      error: false,
      link: generateLink(domain, verdict.status),
      confidenceReasons: log,
      dnssecValidated: verdict.dnssecValidated,
      ...(wildcard !== undefined && { wildcardDetected: wildcard }),
      isParkedByNs,
      evidence: toEvidence(answers, wildcard),
      ...(verdict.unsureReason && { unsureReason: verdict.unsureReason }),
      ...(forSale && { forSale }),
      providerStatuses: Array.from(providerStatuses.values()),
    }
  } catch (rawError) {
    const error = rawError instanceof Error ? rawError : new Error(String(rawError))

    if (abortSignal?.aborted) {
      updateProgressState(CheckStage.CANCELLED, 0, `Check for ${domain} was cancelled`)
      // Abort errors are handled by the caller.
      throw error
    }

    // Failed queries are facts, not exceptions, so this is a fault in the
    // checker or an answer it cannot read.
    updateProgressState(CheckStage.ERROR, 100, error.message)
    const { category, message } = handleError(error)
    return {
      domain,
      status: DomainAvailabilityStatus.ERROR,
      error: true,
      errorCategory: category,
      errorMessage: message,
      link: generateLink(domain, DomainAvailabilityStatus.ERROR),
      confidenceReasons: [...log, 'Error: Failed to check domain availability.'],
      dnssecValidated: false,
      isParkedByNs: false,
      evidence: toEvidence(answers, wildcard),
      providerStatuses: Array.from(providerStatuses.values()),
    }
  }
}

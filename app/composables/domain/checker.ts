import {
    CONFIRMATION_RETRIES,
    CONFIRMATION_TIMEOUT_MS,
    DNS_QUERY_RETRIES,
    DNS_QUERY_TIMEOUT_MS,
} from '~/config/appConfig'
import {
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
} from './constants'
import {
  handleError,
  checkWildcardDNS,
  queryProvider,
  type DohProvider,
  type FetchDnsJsonOptions
} from './dns'
import {
  hasExactAnswer,
  interpretCombinedResults
} from './analysis/interpretation'
import { generateLink } from './utils'
import { getThirdLevelOnlyZone, isKnownWildcardTld, resolveTld } from './tld'
import {
  type DomainResult,
  CheckStage,
  type ProgressState,
  type ProviderQueryResult,
  DomainAvailabilityStatus
} from './types'

const MAX_WILDCARD_PROBE_PROVIDERS = 2

const isNxDomain = (result: ProviderQueryResult): boolean =>
    result.status === 'fulfilled' && result.value.Status === DNS_STATUS_NXDOMAIN

const hasApexExistenceEvidence = (result: ProviderQueryResult, domain: string): boolean =>
    result.status === 'fulfilled' &&
    result.value.Status === DNS_STATUS_NOERROR &&
    hasExactAnswer(result.value, domain, [DNS_RECORD_TYPE_NS, DNS_RECORD_TYPE_SOA])

const throwIfAborted = (signal: AbortSignal | undefined, stage: string) => {
    if (signal?.aborted) {
        throw new Error(`Operation aborted ${stage}`)
    }
}

/**
 * Decides a pending candidate. Every provider must have answered SOA with
 * NXDOMAIN. Answers already collected in the primary phase are reused:
 * re-asking the same resolver mostly returns its own negative-cache entry, so
 * it adds latency but no independent evidence. Only providers without a
 * definitive SOA NXDOMAIN are asked again. The wildcard probe runs alongside,
 * because it can only change the outcome for candidates.
 */
async function confirmAvailability(
    domain: string,
    providers: DohProvider[],
    primaryResults: ProviderQueryResult[],
    signal: AbortSignal | undefined,
    reasons: string[]
): Promise<{ status: DomainAvailabilityStatus, wildcardDetected?: boolean }> {
    const thirdLevelZone = getThirdLevelOnlyZone(domain)
    if (thirdLevelZone) {
        const tld = thirdLevelZone.split('.').pop()
        reasons.push(`Registry .${tld} only sells third-level names such as ${thirdLevelZone}; NXDOMAIN for ${domain} does not mean it can be registered.`)
        return { status: DomainAvailabilityStatus.INDETERMINATE }
    }

    const confirmationOptions: FetchDnsJsonOptions = {
        signal,
        timeoutMs: CONFIRMATION_TIMEOUT_MS,
        maxRetries: CONFIRMATION_RETRIES
    }
    const providersNeedingSoa = providers.filter(provider => !primaryResults.some(result =>
        result.provider === provider.name &&
        result.queryType === DNS_RECORD_TYPE_SOA &&
        isNxDomain(result)
    ))

    const [wildcardOutcomes, soaRetries] = await Promise.all([
        Promise.allSettled(
            providers.slice(0, MAX_WILDCARD_PROBE_PROVIDERS).map(provider => checkWildcardDNS(domain, provider, confirmationOptions))
        ),
        Promise.all(
            providersNeedingSoa.map(provider => queryProvider(provider, domain, DNS_RECORD_TYPE_SOA, confirmationOptions))
        ),
    ])

    const failedWildcardChecks = wildcardOutcomes.filter(outcome => outcome.status === 'rejected').length
    if (failedWildcardChecks > 0) {
        reasons.push(`${failedWildcardChecks}/${wildcardOutcomes.length} wildcard DNS probe(s) failed; continuing with lower confidence.`)
    }

    const wildcardDetected = wildcardOutcomes.some(outcome => outcome.status === 'fulfilled' && outcome.value)
    if (wildcardDetected) {
        reasons.push(`Wildcard DNS detected with random subdomain checks for ${domain}; private DNS availability inference is unsafe. Marking as indeterminate.`)
        return { status: DomainAvailabilityStatus.INDETERMINATE, wildcardDetected }
    }

    soaRetries.forEach(result => {
        const outcome = result.status === 'fulfilled'
            ? `status ${result.value.Status}`
            : `error - ${result.errorMessage}`
        reasons.push(`Confirmation SOA re-query from ${result.provider}: ${outcome}`)
    })

    if (soaRetries.some(result => hasApexExistenceEvidence(result, domain))) {
        reasons.push('Confirmation check found exact SOA/NS evidence. Marking as registered.')
        return { status: DomainAvailabilityStatus.REGISTERED, wildcardDetected }
    }

    const confirmedProviders = providers.length - providersNeedingSoa.length + soaRetries.filter(isNxDomain).length
    if (confirmedProviders >= providers.length) {
        reasons.push(`Confirmation check supports availability finding (${confirmedProviders}/${providers.length} providers answered SOA with NXDOMAIN).`)
        return { status: DomainAvailabilityStatus.AVAILABLE, wildcardDetected }
    }

    reasons.push(`Confirmation check did not reach the required independent NXDOMAIN threshold (${confirmedProviders}/${providers.length}). Marking as indeterminate.`)
    return { status: DomainAvailabilityStatus.INDETERMINATE, wildcardDetected }
}

/**
 * Main function to check domain availability
 *
 * @param domain The domain to check
 * @param providers List of DNS over HTTPS providers to use; the first is the primary
 * @param abortSignal Optional signal to abort the request
 * @param updateProgress Optional callback to update progress
 * @returns Promise resolving to domain availability result
 */
export default async function checkDomainAvailability(
    domain: string,
    providers: DohProvider[],
    abortSignal?: AbortSignal,
    updateProgress?: (state: ProgressState) => void
): Promise<DomainResult> {
    const startTime = performance.now()
    domain = domain.toLowerCase()
    const [primaryProvider] = providers
    if (!primaryProvider) {
        throw new Error('No DNS providers configured')
    }

    // Longest-suffix match so multi-label suffixes like .co.uk are recognized
    // rather than reduced to .uk.
    const tld = resolveTld(domain)
    const knownWildcardTld = isKnownWildcardTld(tld)
    const initialReasons: string[] = []
    if (knownWildcardTld) {
        initialReasons.push(`Note: TLD .${tld} is known to use wildcard DNS responses.`)
    }

    const updateProgressState = (stage: CheckStage, percentage: number, detailedMessage: string) => {
        updateProgress?.({
            percentage,
            stage,
            domainsProcessed: 0, // These will be overridden by caller if part of a batch
            totalDomains: 1,     // These will be overridden by caller if part of a batch
            detailedMessage
        })
    }

    try {
        throwIfAborted(abortSignal, 'before starting')

        const standardQueryOptions: FetchDnsJsonOptions = {
            signal: abortSignal,
            timeoutMs: DNS_QUERY_TIMEOUT_MS,
            maxRetries: DNS_QUERY_RETRIES
        }
        const queryAllProviders = (queryType: number) =>
            providers.map(provider => queryProvider(provider, domain, queryType, standardQueryOptions))

        // NS and SOA on every provider so registration evidence is not gated on
        // a single resolver's cache state.
        updateProgressState(CheckStage.PRIMARY_QUERY, 25, `Performing primary DNS queries for ${domain}...`)
        const providerResults = await Promise.all([
            ...queryAllProviders(DNS_RECORD_TYPE_NS),
            ...queryAllProviders(DNS_RECORD_TYPE_SOA),
        ])
        throwIfAborted(abortSignal, 'during DNS queries')

        // TXT only feeds parking/premium/active-usage labels, which only apply
        // to names that exist, so availability candidates skip it.
        if (providerResults.some(result => hasApexExistenceEvidence(result, domain))) {
            updateProgressState(CheckStage.PRIMARY_QUERY, 45, `Checking TXT signals for ${domain}...`)
            providerResults.push(...await Promise.all(queryAllProviders(DNS_RECORD_TYPE_TXT)))
            throwIfAborted(abortSignal, 'during analysis')
        }

        updateProgressState(CheckStage.ANALYZING, 60, `Analyzing DNS query results for ${domain}...`)
        const domainResult = interpretCombinedResults({
            domain,
            providerResults,
            isKnownWildcardTld: knownWildcardTld,
            primaryProviderNames: [primaryProvider.name],
            initialReasons,
        })

        if (domainResult.status === DomainAvailabilityStatus.PENDING_CONFIRMATION) {
            updateProgressState(CheckStage.CONFIRMATION_QUERY, 85, `Performing confirmation check for ${domain}...`)
            const confirmation = await confirmAvailability(domain, providers, providerResults, abortSignal, domainResult.confidenceReasons)
            domainResult.status = confirmation.status
            domainResult.wildcardDetected = confirmation.wildcardDetected
            throwIfAborted(abortSignal, 'during confirmation check')
        }

        const duration = performance.now() - startTime
        domainResult.confidenceReasons.push(`Query completed in ${duration.toFixed(0)}ms with ${providers.length} providers.`)
        domainResult.link = generateLink(domain, domainResult.status)

        updateProgressState(CheckStage.COMPLETE, 100, `Check complete for ${domain}`)
        return domainResult
    } catch (error) {
        const normalizedError = error instanceof Error ? error : new Error(String(error))

        if (normalizedError.name === 'AbortError' || abortSignal?.aborted) {
            updateProgress?.({
                percentage: 0,
                stage: CheckStage.CANCELLED,
                domainsProcessed: 0,
                totalDomains: 1,
                detailedMessage: `Check for ${domain} was cancelled`
            })

            // Rethrow abort errors to be handled by caller
            throw normalizedError
        }

        console.error('Error checking domain availability:', normalizedError)
        updateProgress?.({
            percentage: 100,
            stage: CheckStage.ERROR,
            domainsProcessed: 0,
            totalDomains: 1,
            detailedMessage: normalizedError.message
        })

        const { category, message } = handleError(normalizedError)

        return {
            domain,
            status: DomainAvailabilityStatus.ERROR,
            error: true,
            errorCategory: category,
            errorMessage: message,
            link: generateLink(domain, DomainAvailabilityStatus.ERROR),
            confidenceReasons: ['Error: Failed to check domain availability.'],
            dnssecValidated: false,
            isParkedByNs: false,
            isParkedByTxt: false
        }
    }
}

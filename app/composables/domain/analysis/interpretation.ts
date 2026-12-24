import type { DnsResponse } from '~/utils/DohResolver'
import {
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
  DNS_STATUS_SERVFAIL,
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_MESSAGES,
} from '../constants'
import { recordTypeLabel } from '../dns'
import {
  DomainAvailabilityStatus,
  ErrorCategory,
  type DomainResult,
  type ProviderQueryResult,
  type TxtAnalysisResult,
} from '../types'
import { isParkingNameserver, analyzeTxtRecordsForParking } from './parking'
import { generateLink } from '../utils'

type ProviderVote = 'available' | 'registered' | 'indeterminate'

interface ProviderEvidence {
  provider: string
  nxDomainCount: number
  // Any NOERROR for the apex, with or without answers. The name exists in
  // that resolver's view, so it vetoes an 'available' vote.
  noErrorCount: number
  servFailCount: number
  // Non-SERVFAIL error rcodes (REFUSED, FORMERR, ...) in a parsed response.
  rcodeErrorCount: number
  // Fetch-level failures (timeout, network, HTTP): provider health only.
  fetchErrorCount: number
  hasExistenceSignal: boolean
  parkedByNs: boolean
  txtAnalysis?: TxtAnalysisResult
  vote: ProviderVote
  firstErrorMessage?: string
}

export interface InterpretationInput {
  domain: string
  providerResults: ProviderQueryResult[]
  isKnownWildcardTld: boolean
  primaryProviderNames: string[]
  initialReasons?: string[]
}

export const normalizeDnsName = (name: string): string => name.toLowerCase().replace(/\.$/, '')

export const hasExactAnswer = (data: DnsResponse, domain: string, recordTypes?: number[]): boolean => {
  const normalizedDomain = normalizeDnsName(domain)
  return (
    data.Answer?.some(record => {
      if (normalizeDnsName(record.name) !== normalizedDomain) return false
      return recordTypes ? recordTypes.includes(record.type) : true
    }) ?? false
  )
}

const createEvidence = (provider: string): ProviderEvidence => ({
  provider,
  nxDomainCount: 0,
  noErrorCount: 0,
  servFailCount: 0,
  rcodeErrorCount: 0,
  fetchErrorCount: 0,
  hasExistenceSignal: false,
  parkedByNs: false,
  vote: 'indeterminate',
})

const decideVote = (evidence: ProviderEvidence): ProviderVote => {
  if (evidence.hasExistenceSignal) return 'registered'

  const isCleanNxDomain =
    evidence.nxDomainCount > 0 &&
    evidence.noErrorCount === 0 &&
    evidence.servFailCount === 0 &&
    evidence.rcodeErrorCount === 0

  return isCleanNxDomain ? 'available' : 'indeterminate'
}

/**
 * Analyzes provider responses and extracts provider-level evidence.
 *
 * The important modeling choice here is that each resolver gets one final vote.
 * Multiple query types from the same resolver are sub-signals, not independent
 * consensus.
 */
function analyzeProviderResponses(
  domain: string,
  providerResults: ProviderQueryResult[],
  primaryProviderNames: string[],
  reasons: string[],
) {
  const providerEvidence = new Map<string, ProviderEvidence>()
  let primaryErrorCategory: ErrorCategory | undefined
  let primaryErrorMessage: string | undefined
  let dnssecValidated = false
  let hasActiveUsageIndicators = false
  let servFailCount = 0
  let noErrorCount = 0
  const uniquePremiumTxtPatterns = new Set<string>()

  const recordFirstError = (category: ErrorCategory, message: string) => {
    if (primaryErrorCategory) return
    primaryErrorCategory = category
    primaryErrorMessage = message
  }

  providerResults.forEach(result => {
    let evidence = providerEvidence.get(result.provider)
    if (!evidence) {
      evidence = createEvidence(result.provider)
      providerEvidence.set(result.provider, evidence)
    }

    const label = `Provider ${result.provider}${primaryProviderNames.includes(result.provider) ? ' (Primary)' : ''} (${recordTypeLabel(result.queryType)})`

    if (result.status === 'rejected') {
      reasons.push(`${label}: Error - ${result.errorMessage}`)
      evidence.fetchErrorCount++
      evidence.firstErrorMessage ??= result.errorMessage
      recordFirstError(result.errorCategory, result.errorMessage)
      return
    }

    const data = result.value
    const statusText = DNS_STATUS_MESSAGES[data.Status] || `Unknown Status ${data.Status}`
    reasons.push(`${label}: ${statusText}${data.Comment ? ` (${data.Comment})` : ''}`)

    if (data.AD) {
      dnssecValidated = true
      reasons.push(' -> DNSSEC validated (AD flag).')
    }

    if (data.Status === DNS_STATUS_NXDOMAIN) {
      evidence.nxDomainCount++
      return
    }

    if (data.Status === DNS_STATUS_SERVFAIL) {
      evidence.servFailCount++
      servFailCount++
      recordFirstError(ErrorCategory.DNS_ERROR, `DNS server failure (SERVFAIL) reported by ${result.provider}`)
      return
    }

    if (data.Status !== DNS_STATUS_NOERROR) {
      evidence.rcodeErrorCount++
      reasons.push(` -> DNS error code ${data.Status}.`)
      recordFirstError(
        ErrorCategory.DNS_ERROR,
        `DNS error ${DNS_STATUS_MESSAGES[data.Status] || data.Status} reported by ${result.provider}`,
      )
      return
    }

    evidence.noErrorCount++
    noErrorCount++

    if (hasExactAnswer(data, domain)) {
      evidence.hasExistenceSignal = true
      reasons.push(' -> Found exact DNS answer for this domain.')
    } else {
      reasons.push(
        ' -> NOERROR without exact answers (NODATA); the name exists for this resolver, so it cannot count toward availability.',
      )
    }

    if (hasExactAnswer(data, domain, [DNS_RECORD_TYPE_NS, DNS_RECORD_TYPE_SOA])) {
      reasons.push(' -> Found exact NS/SOA delegation or zone-apex evidence.')
    }

    if (result.queryType === DNS_RECORD_TYPE_NS) {
      data.Answer?.forEach(record => {
        if (record.type !== DNS_RECORD_TYPE_NS || typeof record.data !== 'string') return
        if (normalizeDnsName(record.name) !== normalizeDnsName(domain)) return

        if (isParkingNameserver(record.data)) {
          evidence.parkedByNs = true
          reasons.push(` -> Found parking nameserver: ${record.data}`)
        }
      })
    }

    if (result.queryType === DNS_RECORD_TYPE_TXT) {
      const txtAnalysis = analyzeTxtRecordsForParking(data)
      evidence.txtAnalysis = txtAnalysis

      if (txtAnalysis.matchedPatterns.length > 0) {
        reasons.push(
          ` -> Found TXT patterns: [${txtAnalysis.matchedPatterns.join(', ')}] (Confidence: ${txtAnalysis.confidence})`,
        )
      }
      if (txtAnalysis.hasActiveUsageIndicators) {
        hasActiveUsageIndicators = true
        reasons.push(' -> Found active domain usage indicators.')
      }
      if (txtAnalysis.isPremium) {
        txtAnalysis.matchedPatterns
          .filter(pattern => /premium|sale|broker|purchase|reserved/i.test(pattern))
          .forEach(pattern => uniquePremiumTxtPatterns.add(pattern))
      }
    }
  })

  const evidences = Array.from(providerEvidence.values())
  evidences.forEach(evidence => {
    evidence.vote = decideVote(evidence)
  })

  const countVotes = (list: ProviderEvidence[], vote: ProviderVote) =>
    list.filter(evidence => evidence.vote === vote).length
  const primaryEvidences = evidences.filter(evidence => primaryProviderNames.includes(evidence.provider))
  const distinctProviderResponses = evidences.length
  const consensusThreshold = Math.max(1, Math.ceil(distinctProviderResponses / 2))
  const premiumTxtConsensusCount = evidences.filter(evidence => evidence.txtAnalysis?.isPremium).length

  return {
    providerEvidence,
    servFailCount,
    noErrorCount,
    dnssecValidated,
    primaryErrorCategory,
    primaryErrorMessage,
    hasActiveUsageIndicators,
    distinctProviderResponses,
    strictAvailabilityThreshold: distinctProviderResponses >= 2 ? 2 : 1,
    availableProviderVotes: countVotes(evidences, 'available'),
    registeredProviderVotes: countVotes(evidences, 'registered'),
    indeterminateProviderVotes: countVotes(evidences, 'indeterminate'),
    partialAvailabilityVotes: evidences.filter(
      evidence => evidence.vote === 'available' && evidence.fetchErrorCount > 0,
    ).length,
    primaryAvailableVotes: countVotes(primaryEvidences, 'available'),
    primaryRegisteredVotes: countVotes(primaryEvidences, 'registered'),
    parkedNsCount: evidences.filter(evidence => evidence.parkedByNs).length,
    parkedTxtConsensusCount: evidences.filter(evidence => evidence.txtAnalysis?.isParked).length,
    premiumTxtConsensusCount,
    uniquePremiumTxtPatterns,
    hasPremiumTxtSignalConsensus: premiumTxtConsensusCount > 0 && premiumTxtConsensusCount >= consensusThreshold,
  }
}

type Analysis = ReturnType<typeof analyzeProviderResponses>

/**
 * Calculate availability score based on provider votes, not raw query count.
 */
function calculateAvailabilityScore(analysis: Analysis, isKnownWildcardTld: boolean): number {
  let score = 0

  score += analysis.availableProviderVotes * 30
  score += analysis.primaryAvailableVotes * 10

  if (
    analysis.availableProviderVotes >= analysis.strictAvailabilityThreshold &&
    analysis.distinctProviderResponses > 1
  ) {
    score += 15
  }

  score -= analysis.registeredProviderVotes * 45
  score -= analysis.indeterminateProviderVotes * 8
  score -= analysis.partialAvailabilityVotes * 8
  score -= analysis.parkedNsCount * 20
  score -= analysis.parkedTxtConsensusCount * 15
  score -= analysis.premiumTxtConsensusCount * 20

  if (analysis.hasActiveUsageIndicators) score -= 60
  if (isKnownWildcardTld) score -= 15

  return score
}

/**
 * Calculate registration score based on provider votes, not raw query count.
 */
function calculateRegistrationScore(analysis: Analysis): number {
  let score = 0

  score += analysis.registeredProviderVotes * 35
  score += analysis.primaryRegisteredVotes * 15
  score += analysis.servFailCount * 10
  score += analysis.parkedNsCount * 20
  score += analysis.parkedTxtConsensusCount * 15
  score += analysis.premiumTxtConsensusCount * 20

  if (analysis.hasActiveUsageIndicators) score += 60

  score -= analysis.availableProviderVotes * 15

  return score
}

/**
 * Determine final status and confidence score based on provider-level evidence.
 */
function determineFinalStatusAndScore(
  availabilityScore: number,
  registrationScore: number,
  analysis: Analysis,
  isKnownWildcardTld: boolean,
  reasons: string[],
): { finalStatus: DomainAvailabilityStatus; confidenceScore: number } {
  reasons.push(`Availability score: ${availabilityScore}, Registration score: ${registrationScore}`)

  if (analysis.hasPremiumTxtSignalConsensus || (analysis.premiumTxtConsensusCount > 0 && registrationScore >= 35)) {
    reasons.push(
      `Premium status detected based on DNS evidence. Matched patterns: [${Array.from(analysis.uniquePremiumTxtPatterns).join(', ')}]`,
    )
    return {
      finalStatus: DomainAvailabilityStatus.PREMIUM,
      confidenceScore: Math.min(90, Math.max(55, registrationScore - availabilityScore / 2)),
    }
  }

  if (analysis.registeredProviderVotes > 0 && registrationScore >= 35) {
    reasons.push(
      `High confidence: ${analysis.registeredProviderVotes}/${analysis.distinctProviderResponses} resolver(s) reported positive existence evidence.`,
    )
    return {
      finalStatus: DomainAvailabilityStatus.REGISTERED,
      confidenceScore: Math.min(95, Math.max(60, registrationScore - availabilityScore)),
    }
  }

  // Any NOERROR for the apex means some resolver sees the name, even when
  // other providers voted available.
  const hasBlockingAvailabilityRisk = analysis.registeredProviderVotes > 0 || analysis.noErrorCount > 0

  if (
    analysis.availableProviderVotes >= analysis.strictAvailabilityThreshold &&
    availabilityScore > 45 &&
    registrationScore < 25 &&
    !hasBlockingAvailabilityRisk
  ) {
    reasons.push(
      `Initial private DNS check suggests availability from ${analysis.availableProviderVotes}/${analysis.distinctProviderResponses} resolver(s). Pending confirmation.`,
    )
    return {
      finalStatus: DomainAvailabilityStatus.PENDING_CONFIRMATION,
      confidenceScore: Math.min(90, Math.max(55, availabilityScore - registrationScore)),
    }
  }

  reasons.push(
    isKnownWildcardTld
      ? 'Low confidence: this TLD is known to produce wildcard or registry-level edge cases.'
      : 'Low confidence: mixed or insufficient private DNS signals for a definitive status.',
  )
  return {
    finalStatus: DomainAvailabilityStatus.INDETERMINATE,
    confidenceScore: Math.max(
      10,
      Math.min(65, 50 - Math.abs(availabilityScore - registrationScore) + analysis.availableProviderVotes * 5),
    ),
  }
}

/**
 * Interprets the combined results of DNS queries to determine domain availability.
 */
export const interpretCombinedResults = ({
  domain,
  providerResults,
  isKnownWildcardTld,
  primaryProviderNames,
  initialReasons = [],
}: InterpretationInput): DomainResult => {
  const reasons = [...initialReasons]
  const analysis = analyzeProviderResponses(domain, providerResults, primaryProviderNames, reasons)
  const availabilityScore = calculateAvailabilityScore(analysis, isKnownWildcardTld)
  const registrationScore = calculateRegistrationScore(analysis)
  const { finalStatus, confidenceScore } = determineFinalStatusAndScore(
    availabilityScore,
    registrationScore,
    analysis,
    isKnownWildcardTld,
    reasons,
  )

  return {
    domain,
    status: finalStatus,
    error: false,
    errorCategory: analysis.primaryErrorCategory,
    errorMessage: analysis.primaryErrorMessage,
    link: generateLink(domain, finalStatus),
    confidenceReasons: reasons,
    confidenceScore,
    dnssecValidated: analysis.dnssecValidated,
    isParkedByNs: analysis.parkedNsCount > 0,
    isParkedByTxt: analysis.parkedTxtConsensusCount > 0,
    providerStatuses: Array.from(analysis.providerEvidence.values()).map(evidence => ({
      name: evidence.provider,
      ok: evidence.fetchErrorCount === 0,
      errorMessage: evidence.firstErrorMessage,
    })),
  }
}

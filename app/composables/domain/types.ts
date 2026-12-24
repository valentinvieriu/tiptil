import type { DnsResponse } from '~/utils/DohResolver'

/**
 * Error categories
 */
export enum ErrorCategory {
  NETWORK = 'NETWORK',
  TIMEOUT = 'TIMEOUT',
  DNS_ERROR = 'DNS_ERROR',
  UNKNOWN = 'UNKNOWN',
}

// Domain availability status
export enum DomainAvailabilityStatus {
  AVAILABLE = 'available',
  REGISTERED = 'registered',
  PREMIUM = 'premium',
  INDETERMINATE = 'indeterminate',
  ERROR = 'error',
  PENDING_CONFIRMATION = 'pending_confirmation',
}

// Per-provider summary surfaced on every DomainResult so consumers (worker
// progress, UI) can read structured evidence instead of grepping
// confidenceReasons strings. `ok` is true iff every query against this
// provider produced a parseable DNS response (NXDOMAIN / NOERROR / SERVFAIL
// rcode etc.); a fetch-level rejection (timeout, network, HTTP error) flips
// it to false. `errorMessage` is the first error encountered, for display.
export interface ProviderStatus {
  name: string
  ok: boolean
  errorMessage?: string
}

export type RdapVerificationStatus = 'found' | 'not_found' | 'unsupported' | 'rate_limited' | 'error'

export interface RdapVerification {
  status: RdapVerificationStatus
  checkedAt: string
  baseUrl?: string
  httpStatus?: number
  errorMessage?: string
  domainStatuses?: string[]
}

// Domain result interface
export interface DomainResult {
  domain: string
  status: DomainAvailabilityStatus
  error: boolean
  errorCategory?: ErrorCategory
  errorMessage?: string
  link: string
  confidenceReasons: string[]
  confidenceScore?: number
  dnssecValidated?: boolean
  wildcardDetected?: boolean
  isParkedByNs: boolean
  isParkedByTxt: boolean
  providerStatuses?: ProviderStatus[]
  rdapVerification?: RdapVerification
}

// Outcome of one DoH query against one provider. Queries never reject; fetch
// failures are captured as 'rejected' so every provider keeps its vote slot.
export type ProviderQueryResult =
  | { status: 'fulfilled'; value: DnsResponse; provider: string; queryType: number }
  | {
      status: 'rejected'
      reason: Error
      provider: string
      queryType: number
      errorCategory: ErrorCategory
      errorMessage: string
    }

// TXT analysis result interface
export interface TxtAnalysisResult {
  isParked: boolean
  isPremium: boolean
  confidence: number
  matchedPatterns: string[]
  hasActiveUsageIndicators: boolean
}

// Domain check stages
export enum CheckStage {
  PREPARING = 'preparing',
  WILDCARD_CHECK = 'wildcard_check',
  PRIMARY_QUERY = 'primary_query',
  ANALYZING = 'analyzing',
  CONFIRMATION_QUERY = 'confirmation_query',
  FINALIZING = 'finalizing',
  COMPLETE = 'complete',
  ERROR = 'error',
  CANCELLED = 'cancelled',
}

// Progress state interface
export interface ProgressState {
  percentage: number
  currentDomain?: string
  stage: CheckStage
  domainsProcessed: number
  totalDomains: number
  detailedMessage?: string
  providers?: Array<{ url: string; name?: string; active: boolean }>
  errors?: string[]
  currentQueryType?: string
  currentStageStartTime?: number
}

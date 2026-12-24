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
  // The registry answered "no record" but also said the name is not for sale
  // (reserved or blocked). Only a registry lookup can produce this.
  RESERVED = 'reserved',
  /** @deprecated No DNS record proves a registry premium price. Being removed. */
  PREMIUM = 'premium',
  INDETERMINATE = 'indeterminate',
  ERROR = 'error',
  /** @deprecated Being removed with the scoring step. */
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

// What one resolver said about the name in one query, as a fact the page can
// show without parsing log text.
// - delegated: NS records for exactly this name, so it is registered.
// - exists: NOERROR, so the registry zone holds the name (a DS query, or an
//   odd NS answer).
// - not-delegated: NOERROR from the registry's own zone without a delegation.
//   Only a wildcard ending answers this for a free name.
// - no-such-name: NXDOMAIN.
// - server-failure: SERVFAIL, usually broken nameservers of a taken name.
// - other-error: any other DNS error code.
// - no-answer: timeout, network or HTTP failure. Says nothing about the name.
export type DnsOutcome =
  | 'delegated'
  | 'exists'
  | 'not-delegated'
  | 'no-such-name'
  | 'server-failure'
  | 'other-error'
  | 'no-answer'

export interface DnsEvidence {
  provider: string
  recordType: 'NS' | 'DS'
  outcome: DnsOutcome
  // Resolver comment or fetch error, for the evidence log.
  detail?: string
}

// Why a result is INDETERMINATE. no-answer: a resolver did not answer, so
// checking again can settle it. cannot-tell: DNS answered, but the answers do
// not decide it, so only the registry or a registrar can.
export type UnsureReason = 'no-answer' | 'cannot-tell'

// The owner's own "_for-sale" TXT record (RFC 10023). Untrusted text: show it
// as text, and link only to a validated https/http/mailto/tel URL.
export interface ForSaleNotice {
  url?: string
  text?: string
  price?: string
}

// Where an expired or suspended registration stands, from RDAP status values.
// - redemption: expired; only the old owner can still restore it. Registries
//   often show "pending delete" during this time as well.
// - pending-delete: can no longer be restored; about to be deleted, then open
//   to anyone.
// - on-hold: registered but switched off in DNS (client hold, server hold).
export type RegistrationPhase = 'redemption' | 'pending-delete' | 'on-hold'

export type RdapVerificationStatus = 'found' | 'not_found' | 'unsupported' | 'rate_limited' | 'error'

export interface RdapVerification {
  status: RdapVerificationStatus
  checkedAt: string
  baseUrl?: string
  httpStatus?: number
  errorMessage?: string
  domainStatuses?: string[]
  // Set when status is 'found' and the registration is expiring or suspended.
  // redemption (also "pending restore") wins over pending-delete, which wins
  // over on-hold.
  phase?: RegistrationPhase
  // ISO date from the RDAP "expiration" event, when the registry gives one.
  expiresAt?: string
  // Set when status is 'not_found' but the registry says the name is not for
  // sale: its own sentence, for display as text.
  reservedNote?: string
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
  /** @deprecated Being removed; TXT records no longer mark parking. */
  isParkedByTxt?: boolean
  // Every DNS query that decided this result, in the order it was asked.
  evidence?: DnsEvidence[]
  // Set only when status is INDETERMINATE.
  unsureReason?: UnsureReason
  // Set only for REGISTERED names whose owner published a for-sale record.
  forSale?: ForSaleNotice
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

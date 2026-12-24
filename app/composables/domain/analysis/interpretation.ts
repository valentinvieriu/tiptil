import type { DnsResponse } from '~/utils/DohResolver'
import {
  DNS_RECORD_TYPE_DS,
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
  DNS_STATUS_SERVFAIL,
} from '../constants'
import {
  DomainAvailabilityStatus,
  type DnsEvidence,
  type DnsOutcome,
  type ProviderQueryResult,
  type UnsureReason,
} from '../types'

// The rules that turn DNS answers into a status. Everything here is pure: the
// checker decides what to ask, this file decides what the answers mean.

/** One resolver's answer about the name, plus what the rules need from it. */
export interface NameAnswer extends DnsEvidence {
  // The resolver validated the answer with DNSSEC (AD flag).
  signed: boolean
}

export interface NameFacts {
  domain: string
  // Every NS and DS answer about the name, in the order it was asked.
  answers: NameAnswer[]
  // Does the ending answer for names nobody registered? Undefined: not tested,
  // or the test gave no result.
  wildcard?: boolean
  // Wildcard endings only: the name has the same address as a random name.
  sharesWildcardAddress?: boolean
  // A wildcard or address test got no answer from a resolver.
  testFailed?: boolean
  // Set when the registry sells names only one level down, such as com.br.
  thirdLevelOnlyZone?: string | null
}

export interface Verdict {
  status: DomainAvailabilityStatus
  unsureReason?: UnsureReason
  // One sentence for the log.
  reason: string
  // True when every answer the verdict rests on was signed.
  dnssecValidated: boolean
}

export const normalizeDnsName = (name: string): string => name.toLowerCase().replace(/\.$/, '')

/** Records of one type that belong to exactly this name, not to a CNAME target or a parent. */
export const getOwnRecords = (data: DnsResponse, domain: string, recordType: number): string[] =>
  (data.Answer ?? [])
    .filter(record => record.type === recordType && normalizeDnsName(record.name) === normalizeDnsName(domain))
    .map(record => String(record.data))

/**
 * True for "no such record" from the registry's own zone. Some suffixes live
 * inside their parent's zone (co.zm answers as zm), so a parent counts too.
 */
export const isRegistryNodata = (data: DnsResponse, suffix: string): boolean => {
  if (data.Status !== DNS_STATUS_NOERROR || data.Answer?.length) return false
  const soa = data.Authority?.find(record => record.type === DNS_RECORD_TYPE_SOA)
  const zone = soa ? normalizeDnsName(soa.name) : ''
  return zone !== '' && (suffix === zone || suffix.endsWith(`.${zone}`))
}

const readOutcome = (data: DnsResponse, recordType: DnsEvidence['recordType'], domain: string, suffix: string) => {
  if (data.Status === DNS_STATUS_NXDOMAIN) return 'no-such-name'
  if (data.Status === DNS_STATUS_SERVFAIL) return 'server-failure'
  if (data.Status !== DNS_STATUS_NOERROR) return 'other-error'

  // An empty DS answer is only "not delegated" for now: it proves that the
  // name exists once the ending is known not to be a wildcard.
  if (recordType === 'DS') return getOwnRecords(data, domain, DNS_RECORD_TYPE_DS).length ? 'exists' : 'not-delegated'

  if (getOwnRecords(data, domain, DNS_RECORD_TYPE_NS).length) return 'delegated'
  return isRegistryNodata(data, suffix) ? 'not-delegated' : 'exists'
}

const MAX_DETAIL_LENGTH = 300

/** Reduces one NS or DS query about the name to a fact. */
export const readAnswer = (
  result: ProviderQueryResult,
  recordType: DnsEvidence['recordType'],
  domain: string,
  suffix: string,
): NameAnswer => {
  const base = { provider: result.provider, recordType }
  if (result.status === 'rejected') {
    return { ...base, outcome: 'no-answer', signed: false, detail: result.errorMessage }
  }

  const outcome: DnsOutcome = readOutcome(result.value, recordType, domain, suffix)
  const comment = [result.value.Comment ?? []].flat().join(' ').slice(0, MAX_DETAIL_LENGTH)
  return { ...base, outcome, signed: result.value.AD === true, ...(comment ? { detail: comment } : {}) }
}

/**
 * True when an answer proves on its own that the name is registered. "Not
 * delegated" still means the registry's zone holds the name, unless the ending
 * says so for every name.
 */
export const provesExistence = (answer: NameAnswer, wildcard: boolean | undefined): boolean => {
  if (answer.outcome === 'delegated') return true
  if (answer.outcome === 'exists') return answer.recordType === 'DS'
  return answer.outcome === 'not-delegated' && wildcard === false
}

const countProviders = (answers: NameAnswer[]): number => new Set(answers.map(answer => answer.provider)).size

/**
 * Two different resolvers say that the name does not exist, and no answer hints
 * that it does. An empty or odd NOERROR is no proof, but it is such a hint.
 */
const isAgreedNxDomain = (answers: NameAnswer[]): boolean =>
  countProviders(answers.filter(answer => answer.outcome === 'no-such-name')) >= 2 &&
  !answers.some(answer => answer.outcome === 'not-delegated' || answer.outcome === 'exists')

/** Two different resolvers show no delegation, and no answer says anything else. */
export const isAgreedUndelegated = (answers: NameAnswer[]): boolean => {
  const answered = answers.filter(answer => answer.outcome !== 'no-answer')
  return (
    answered.every(answer => answer.outcome === 'not-delegated') &&
    countProviders(answered.filter(answer => answer.recordType === 'NS')) >= 2
  )
}

/** True when an answer is missing that another try can give. */
const isAnswerMissing = ({ answers, testFailed }: NameFacts): boolean => {
  const failed = answers.filter(answer => answer.outcome === 'no-answer')
  if (testFailed || failed.some(answer => answer.recordType === 'DS')) return true

  // A resolver that answers DS but not NS works: it waits for the name's own
  // nameservers. They are silent, so another try gives the same.
  const hasSilentNameservers = failed.some(({ provider }) =>
    answers.some(answer => answer.provider === provider && answer.recordType === 'DS'),
  )
  return failed.length > 0 && !hasSilentNameservers
}

const allSigned = (answers: NameAnswer[]): boolean => answers.length > 0 && answers.every(answer => answer.signed)

/**
 * Decides the status. The order of the rules is the point: any proof that the
 * name exists beats any "no such name", and "available" needs two different
 * resolvers that agree. What is left is indeterminate.
 */
export const decideStatus = (facts: NameFacts): Verdict => {
  const { domain, answers, wildcard, sharesWildcardAddress, thirdLevelOnlyZone } = facts

  const proof = answers.find(answer => provesExistence(answer, wildcard))
  if (proof) {
    return {
      status: DomainAvailabilityStatus.REGISTERED,
      reason:
        proof.outcome === 'delegated'
          ? `Registered: ${proof.provider} found nameservers for this name.`
          : `Registered: ${proof.provider} says that the registry's zone holds this name.`,
      dnssecValidated: allSigned([proof]),
    }
  }

  const unsure = (unsureReason: UnsureReason, reason: string): Verdict => ({
    status: DomainAvailabilityStatus.INDETERMINATE,
    unsureReason,
    reason,
    dnssecValidated: false,
  })

  const noSuchName = answers.filter(answer => answer.outcome === 'no-such-name')
  // On a wildcard ending a free name never gets "no such name". It is free when
  // nobody shows a delegation and it behaves like a random name.
  const wildcardFree = wildcard === true && sharesWildcardAddress === true && isAgreedUndelegated(answers)

  if (thirdLevelOnlyZone && (noSuchName.length > 0 || wildcardFree)) {
    const tld = domain.split('.').pop()
    return unsure(
      'cannot-tell',
      `Registry .${tld} only sells third-level names such as ${thirdLevelOnlyZone}; NXDOMAIN for ${domain} does not mean it can be registered.`,
    )
  }

  if (isAgreedNxDomain(answers)) {
    return {
      status: DomainAvailabilityStatus.AVAILABLE,
      reason: 'Available: two resolvers say that this name does not exist.',
      dnssecValidated: allSigned(noSuchName),
    }
  }

  if (wildcardFree) {
    return {
      status: DomainAvailabilityStatus.AVAILABLE,
      reason: 'Available: two resolvers found no nameservers, and the name has the same address as a random name.',
      dnssecValidated: allSigned(answers.filter(answer => answer.outcome === 'not-delegated')),
    }
  }

  if (isAnswerMissing(facts)) {
    return unsure('no-answer', 'Unsure: a resolver did not answer. Checking again can settle it.')
  }
  if (wildcard) {
    return unsure('cannot-tell', 'Unsure: this ending answers for every name (a wildcard), so DNS cannot decide it.')
  }
  return unsure('cannot-tell', 'Unsure: the DNS answers do not decide it.')
}

/** The facts as the page shows them, with an empty DS answer in its final meaning. */
export const toEvidence = (answers: NameAnswer[], wildcard: boolean | undefined): DnsEvidence[] =>
  answers.map(({ signed: _signed, ...answer }) => ({
    ...answer,
    outcome:
      answer.recordType === 'DS' && provesExistence({ ...answer, signed: false }, wildcard) ? 'exists' : answer.outcome,
  }))

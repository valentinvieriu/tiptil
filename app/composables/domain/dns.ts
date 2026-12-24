import type { DnsResponse } from '~/utils/DohResolver'
import { DohResolver } from '~/utils/DohResolver'
import { 
  TIMEOUT_MS, 
  MAX_RETRIES, 
  INITIAL_RETRY_DELAY_MS,
  MAX_RETRY_DELAY_MS
} from '~/config/appConfig'
import {
  DNS_RECORD_TYPE_A,
  DNS_RECORD_TYPE_AAAA,
  DNS_RECORD_TYPE_CNAME,
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_NOERROR,
} from './constants'
import { ErrorCategory, type ProviderQueryResult } from './types'

// We need to define this type here since it's not exported from DohResolver
export interface DohProvider {
  name: string;
  baseUrl: string;
  headers?: Record<string, string>;
}

export interface FetchDnsJsonOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
  initialRetryDelayMs?: number;
  maxRetryDelayMs?: number;
}

interface ResolvedFetchDnsJsonOptions {
  signal?: AbortSignal;
  timeoutMs: number;
  maxRetries: number;
  initialRetryDelayMs: number;
  maxRetryDelayMs: number;
}

const resolveFetchOptions = (signalOrOptions?: AbortSignal | FetchDnsJsonOptions): ResolvedFetchDnsJsonOptions => {
  if (signalOrOptions && 'aborted' in signalOrOptions) {
    return {
      signal: signalOrOptions,
      timeoutMs: TIMEOUT_MS,
      maxRetries: MAX_RETRIES,
      initialRetryDelayMs: INITIAL_RETRY_DELAY_MS,
      maxRetryDelayMs: MAX_RETRY_DELAY_MS,
    }
  }

  return {
    signal: signalOrOptions?.signal,
    timeoutMs: signalOrOptions?.timeoutMs ?? TIMEOUT_MS,
    maxRetries: signalOrOptions?.maxRetries ?? MAX_RETRIES,
    initialRetryDelayMs: signalOrOptions?.initialRetryDelayMs ?? INITIAL_RETRY_DELAY_MS,
    maxRetryDelayMs: signalOrOptions?.maxRetryDelayMs ?? MAX_RETRY_DELAY_MS,
  }
}

const HTTP_STATUS_PATTERN = /(?:status|http error:?)\s*(\d{3})/i

const getHttpStatus = (error: Error): number | null => {
  const match = error.message.match(HTTP_STATUS_PATTERN)
  return match?.[1] ? parseInt(match[1], 10) : null
}

const toError = (error: unknown): Error => error instanceof Error ? error : new Error(String(error))

// Centralized error classification. Fetch-level failures describe provider
// health only; none of them is evidence about the domain itself. SERVFAIL and
// REFUSED arrive as DNS rcodes in a fulfilled response and are interpreted
// separately.
export const handleError = (error: Error): { category: ErrorCategory, message: string } => {
    const lowerMessage = error.message.toLowerCase()

    if (error.name === 'AbortError' || lowerMessage.includes('timeout') || lowerMessage.includes('timed out')) {
      return { category: ErrorCategory.TIMEOUT, message: 'DNS request timed out' }
    }

    if (error instanceof TypeError && (error.message.includes('NetworkError') || error.message.includes('fetch'))) {
      return { category: ErrorCategory.NETWORK, message: 'Network connection issue' }
    }

    const httpStatus = getHttpStatus(error)
    if (httpStatus !== null) {
      return {
        category: ErrorCategory.DNS_ERROR,
        message: httpStatus >= 500 ? `DoH provider server error (${httpStatus})` : `DoH query failed with HTTP ${httpStatus}`,
      }
    }

    return { category: ErrorCategory.DNS_ERROR, message: `DNS lookup error: ${error.message}` }
  }

const RECORD_TYPE_LABELS: Record<number, string> = {
  [DNS_RECORD_TYPE_A]: 'A',
  [DNS_RECORD_TYPE_AAAA]: 'AAAA',
  [DNS_RECORD_TYPE_CNAME]: 'CNAME',
  [DNS_RECORD_TYPE_NS]: 'NS',
  [DNS_RECORD_TYPE_SOA]: 'SOA',
  [DNS_RECORD_TYPE_TXT]: 'TXT',
}

export const recordTypeLabel = (recordType: number): string => RECORD_TYPE_LABELS[recordType] ?? String(recordType)

// DNS Fetching Logic
export const fetchDnsJson = async (
  provider: DohProvider,
  domain: string,
  recordType: number,
  signalOrOptions?: AbortSignal | FetchDnsJsonOptions
): Promise<DnsResponse> => {
    const {
      signal,
      timeoutMs,
      maxRetries,
      initialRetryDelayMs,
      maxRetryDelayMs,
    } = resolveFetchOptions(signalOrOptions);
    const resolver = new DohResolver(provider.baseUrl);
    let lastError: Error = new Error('Unknown error during DNS fetch');

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      try {
        return await resolver.query(domain, recordType, 'GET', provider.headers, timeoutMs, signal);
      } catch (rawError) {
        lastError = toError(rawError);

        // Handle explicit abort signal - Non-retryable
        if (signal?.aborted) {
          throw new Error('Operation cancelled by user');
        }

        const { category, message } = handleError(lastError);
        const httpStatus = getHttpStatus(lastError);
        const isTransientHttp = httpStatus !== null && (httpStatus === 429 || (httpStatus >= 500 && httpStatus <= 504));

        // SERVFAIL/REFUSED are rcodes in a successful response, so they never
        // reach this retry path.
        const isRetryable = (
          category === ErrorCategory.TIMEOUT ||
          category === ErrorCategory.NETWORK ||
          isTransientHttp
        ) && attempt <= maxRetries;

        if (!isRetryable) {
          console.warn(
            `[DNS] Non-retryable error for ${domain} (${recordTypeLabel(recordType)}) with ${provider.name} ` +
            `after ${attempt} attempt(s): ${message}`
          );
          break;
        }

        // Exponential backoff with +/- 10% jitter
        const baseDelay = Math.min(initialRetryDelayMs * Math.pow(2, attempt - 1), maxRetryDelayMs);
        const waitTime = Math.max(0, baseDelay + baseDelay * 0.2 * (Math.random() - 0.5));

        console.warn(
          `[DNS] Retrying query for ${domain} (${recordTypeLabel(recordType)}) with ${provider.name} ` +
          `(Attempt ${attempt}/${maxRetries}) after ${category} error. ` +
          `Waiting ${waitTime.toFixed(0)}ms. Error: ${message}`
        );

        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }

    throw lastError;
}

/**
 * Runs one query and folds fetch failures into a 'rejected' result, so callers
 * can Promise.all a batch without losing sibling answers.
 */
export const queryProvider = async (
  provider: DohProvider,
  domain: string,
  queryType: number,
  options?: FetchDnsJsonOptions
): Promise<ProviderQueryResult> => {
  try {
    const value = await fetchDnsJson(provider, domain, queryType, options)
    return { status: 'fulfilled', value, provider: provider.name, queryType }
  } catch (rawError) {
    const reason = toError(rawError)
    const { category, message } = handleError(reason)
    return {
      status: 'rejected',
      reason,
      provider: provider.name,
      queryType,
      errorCategory: category,
      errorMessage: message,
    }
  }
}

// Check Wildcard DNS
//
// Probes two random subdomains (one A, one AAAA) and flags a wildcard if
// either resolves. Under RFC 8020 an NXDOMAIN apex has no descendants, so for
// an availability candidate this only fires when something synthesizes
// answers (a TLD wildcard, or a resolver rewriting NXDOMAIN). It is a cheap
// guard, which is why the checker only runs it for availability candidates.
const RESOLVING_RECORD_TYPES = [DNS_RECORD_TYPE_A, DNS_RECORD_TYPE_AAAA, DNS_RECORD_TYPE_CNAME]

const generateRandomLabel = (): string =>
  `check-${Math.random().toString(36).substring(2, 10)}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`

export const checkWildcardDNS = async (
  domain: string,
  provider: DohProvider,
  options?: FetchDnsJsonOptions
): Promise<boolean> => {
    const providerName = provider.name ?? 'Unknown Provider'
    const probes = [
      { label: generateRandomLabel(), recordType: DNS_RECORD_TYPE_A },
      { label: generateRandomLabel(), recordType: DNS_RECORD_TYPE_AAAA },
    ]

    // Use allSettled so a sibling probe failure (e.g., one type times out)
    // cannot wipe out a positive wildcard signal from the other probe. We
    // still re-throw when no probe was positive AND at least one failed, so
    // the caller can correctly decrement confidence on a fully-failed check.
    const probeOutcomes = await Promise.allSettled(probes.map(async probe => {
      const probeDomain = `${probe.label}.${domain}`
      const data = await fetchDnsJson(provider, probeDomain, probe.recordType, options)
      const hasResolvingAnswer = data.Answer?.some(r => RESOLVING_RECORD_TYPES.includes(r.type)) ?? false
      return {
        probeDomain,
        recordType: probe.recordType,
        isWildcard: data.Status === DNS_STATUS_NOERROR && hasResolvingAnswer,
        status: data.Status,
        answerCount: data.Answer?.length ?? 0,
      }
    }))

    const fulfilled = probeOutcomes
      .filter((o): o is PromiseFulfilledResult<{ probeDomain: string; recordType: number; isWildcard: boolean; status: number; answerCount: number }> => o.status === 'fulfilled')
      .map(o => o.value)
    const rejected = probeOutcomes.filter(o => o.status === 'rejected') as PromiseRejectedResult[]

    const isWildcardDetected = fulfilled.some(result => result.isWildcard)

    if (isWildcardDetected) {
      const positives = fulfilled.filter(result => result.isWildcard).map(result => `${result.probeDomain} (type ${result.recordType})`)
      console.info(`[Domain Check Logic] Wildcard detected for ${domain} via ${providerName}: ${positives.join(', ')}`)
      return true
    }

    if (fulfilled.length > 0) {
      const summary = fulfilled.map(result => `${result.probeDomain} status=${result.status} answers=${result.answerCount}`).join('; ')
      console.info(`[Domain Check Logic] No wildcard detected for ${domain} via ${providerName} (${summary})`)
      return false
    }

    // No probe succeeded — surface the failure so the caller can mark this
    // provider's wildcard probe as failed.
    const firstRejection = rejected[0]?.reason instanceof Error
      ? rejected[0].reason
      : new Error(String(rejected[0]?.reason ?? 'Unknown wildcard probe error'))
    const { message } = handleError(firstRejection)
    console.warn(`[Domain Check Logic] Wildcard check failed for ${domain} via ${providerName}: ${message}. Proceeding as non-wildcard.`)
    throw firstRejection
}

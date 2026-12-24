import type { DnsResponse } from '~/utils/DohResolver'
import { DohResolver } from '~/utils/DohResolver'
import { DNS_QUERY_RETRIES, DNS_QUERY_TIMEOUT_MS, DNS_RETRY_DELAY_MS } from '~/config/appConfig'
import { ErrorCategory, type ProviderQueryResult } from './types'

export interface DohProvider {
  name: string
  baseUrl: string
  headers?: Record<string, string>
  params?: Record<string, string>
}

export interface FetchDnsJsonOptions {
  signal?: AbortSignal
  timeoutMs?: number
  maxRetries?: number
}

const HTTP_STATUS_PATTERN = /(?:status|http error:?)\s*(\d{3})/i

const getHttpStatus = (error: Error): number | null => {
  const match = error.message.match(HTTP_STATUS_PATTERN)
  return match?.[1] ? parseInt(match[1], 10) : null
}

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)))

// Centralized error classification. Fetch-level failures describe provider
// health only; none of them is evidence about the domain itself. SERVFAIL and
// REFUSED arrive as DNS rcodes in a fulfilled response and are interpreted
// separately.
export const handleError = (error: Error): { category: ErrorCategory; message: string } => {
  const lowerMessage = error.message.toLowerCase()

  if (error.name === 'AbortError' || lowerMessage.includes('timeout') || lowerMessage.includes('timed out')) {
    return { category: ErrorCategory.TIMEOUT, message: 'DNS request timed out' }
  }

  // Chrome says "Failed to fetch", Firefox "NetworkError", Safari "Load failed".
  if (error instanceof TypeError && /networkerror|fetch|load failed/.test(lowerMessage)) {
    return { category: ErrorCategory.NETWORK, message: 'Network connection issue' }
  }

  const httpStatus = getHttpStatus(error)
  if (httpStatus !== null) {
    return {
      category: ErrorCategory.DNS_ERROR,
      message:
        httpStatus >= 500 ? `DoH provider server error (${httpStatus})` : `DoH query failed with HTTP ${httpStatus}`,
    }
  }

  return { category: ErrorCategory.DNS_ERROR, message: `DNS lookup error: ${error.message}` }
}

// SERVFAIL and REFUSED are rcodes in a successful response, so they are never
// retried here.
const isRetryable = (error: Error): boolean => {
  const { category } = handleError(error)
  if (category === ErrorCategory.TIMEOUT || category === ErrorCategory.NETWORK) return true
  const httpStatus = getHttpStatus(error)
  return httpStatus !== null && (httpStatus === 429 || (httpStatus >= 500 && httpStatus <= 504))
}

export const fetchDnsJson = async (
  provider: DohProvider,
  domain: string,
  recordType: number,
  { signal, timeoutMs = DNS_QUERY_TIMEOUT_MS, maxRetries = DNS_QUERY_RETRIES }: FetchDnsJsonOptions = {},
): Promise<DnsResponse> => {
  const resolver = new DohResolver(provider.baseUrl, provider.params)

  for (let attempt = 0; ; attempt++) {
    try {
      return await resolver.query(domain, recordType, 'GET', provider.headers, timeoutMs, signal)
    } catch (rawError) {
      if (signal?.aborted) throw new Error('Operation cancelled by user')

      const error = toError(rawError)
      if (attempt >= maxRetries || !isRetryable(error)) throw error

      // Exponential backoff with +/- 10% jitter
      const delay = DNS_RETRY_DELAY_MS * 2 ** attempt * (0.9 + Math.random() * 0.2)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}

/**
 * Runs one query and folds fetch failures into a 'rejected' result, so a
 * failed resolver is one more fact for the checker instead of an exception.
 */
export const queryProvider = async (
  provider: DohProvider,
  domain: string,
  queryType: number,
  options?: FetchDnsJsonOptions,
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

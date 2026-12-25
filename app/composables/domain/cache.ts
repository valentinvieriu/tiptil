import { DomainAvailabilityStatus, type DomainResult } from './types'

// Normalize input so 'Foo  ' and 'foo' produce the same FQDNs. IDN/punycode
// is intentionally not handled here: the form regex blocks non-ASCII labels.
export const normalizeCheckRequest = (
  domainName: string,
  selectedTLDs: string[],
): { normalizedDomain: string; sortedTLDs: string[] } => ({
  normalizedDomain: domainName.trim().toLowerCase(),
  sortedTLDs: Array.from(new Set(selectedTLDs.map(tld => tld.toLowerCase()))).sort(),
})

// Only definitive results are cached. INDETERMINATE and ERROR rows are usually
// caused by transient resolver or network trouble, so a re-check must hit DNS.
export const isCacheableResult = (result: DomainResult): boolean =>
  result.status === DomainAvailabilityStatus.AVAILABLE ||
  result.status === DomainAvailabilityStatus.REGISTERED ||
  result.status === DomainAvailabilityStatus.RESERVED

// Results held by Vue are reactive proxies, which structuredClone rejects.
const cloneResult = (result: DomainResult): DomainResult => JSON.parse(JSON.stringify(result))

const CACHE_TTL_MS = 5 * 60 * 1000

/**
 * Per-domain result cache, so overlapping searches ("foo" with popular TLDs,
 * then popular + country) only re-check the domains that are new or stale.
 */
export const createResultCache = (ttlMs: number = CACHE_TTL_MS, now: () => number = Date.now) => {
  const entries = new Map<string, { result: DomainResult; storedAt: number }>()

  return {
    get(domain: string): DomainResult | undefined {
      const entry = entries.get(domain)
      if (!entry) return undefined

      if (now() - entry.storedAt >= ttlMs) {
        entries.delete(domain)
        return undefined
      }

      return cloneResult(entry.result)
    },

    // Storing a non-definitive result evicts any older definitive entry, so a
    // domain that just turned uncertain is re-checked next time.
    set(result: DomainResult) {
      if (!isCacheableResult(result)) {
        entries.delete(result.domain)
        return
      }

      entries.set(result.domain, { result: cloneResult(result), storedAt: now() })
    },
  }
}

export type ResultCache = ReturnType<typeof createResultCache>

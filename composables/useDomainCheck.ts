import { ref, reactive, computed } from 'vue'
import {
  DomainAvailabilityStatus,
  ErrorCategory,
  CheckStage,
  type ProgressState,
  type DomainResult,
  generateLink,
  checkRdapDomain,
  applyRdapVerification,
  canRequestRdapVerification,
  isTransientRdapFailure,
  type RdapVerification
} from './domain'
import { createResultCache, normalizeCheckRequest } from './domain/cache'

// --- Re-export Enums and Types ---
export { DomainAvailabilityStatus, ErrorCategory, CheckStage };

// --- UI Messages ---
// "Likely Available" rather than "Available": this app uses recursive
// DNS only, which cannot prove registry availability (NXDOMAIN can hide
// registered-but-undelegated, reserved, or premium names). The phrasing nudges
// the user to confirm with a registrar/RDAP before acting.
export const statusMessages = {
  [DomainAvailabilityStatus.AVAILABLE]: 'Likely Available',
  [DomainAvailabilityStatus.REGISTERED]: 'Already Registered',
  [DomainAvailabilityStatus.PREMIUM]: 'Premium Domain',
  [DomainAvailabilityStatus.INDETERMINATE]: 'Status Uncertain',
  [DomainAvailabilityStatus.ERROR]: 'Check Failed'
}

export const stageMessages = {
  [CheckStage.PREPARING]: 'Preparing domain list...',
  [CheckStage.WILDCARD_CHECK]: 'Checking for wildcard DNS configuration...',
  [CheckStage.PRIMARY_QUERY]: 'Performing primary domain checks...',
  [CheckStage.CONFIRMATION_QUERY]: 'Confirming availability status...',
  [CheckStage.ANALYZING]: 'Analyzing results...',
  [CheckStage.FINALIZING]: 'Finalizing and sorting results...',
  [CheckStage.COMPLETE]: 'Check complete!',
  [CheckStage.CANCELLED]: 'Check cancelled by user.',
  [CheckStage.ERROR]: 'An error occurred during the check.'
}

// --- Vue Composable Specifics ---
interface RdapCacheEntry {
  verification: RdapVerification
  timestamp: number
}

interface GroupedResults {
  available: DomainResult[]
  notAvailable: DomainResult[]
  premium: DomainResult[]
  other: DomainResult[]
}

const CACHE_TTL_MS = 5 * 60 * 1000
const RDAP_CACHE_TTL_MS = 5 * 60 * 1000

export const useDomainCheck = (options: { concurrency?: number } = {}) => {
  const results = reactive<DomainResult[]>([])
  const progress = ref<ProgressState>({
    percentage: 0,
    stage: CheckStage.PREPARING,
    domainsProcessed: 0,
    totalDomains: 0
  })
  const isChecking = ref(false)
  // Plain (non-reactive) caches: nothing renders them directly.
  const resultCache = createResultCache(CACHE_TTL_MS)
  const rdapCache = new Map<string, RdapCacheEntry>()
  let worker: Worker | null = null
  let abortController: AbortController | null = null

  // Always default concurrency, removed useWorkers
  const { concurrency = 5 } = options

  const groupedResults = computed<GroupedResults>(() => ({
    available: results.filter(result => result.status === DomainAvailabilityStatus.AVAILABLE),
    notAvailable: results.filter(result => result.status === DomainAvailabilityStatus.REGISTERED),
    premium: results.filter(result => result.status === DomainAvailabilityStatus.PREMIUM),
    other: results.filter(result => result.status === DomainAvailabilityStatus.INDETERMINATE || result.status === DomainAvailabilityStatus.ERROR)
  }))

  const cleanupWorker = () => {
    if (worker) {
      worker.terminate()
      worker = null
    }
  }

  const cancelCheck = () => {
    if (!isChecking.value) return

    // Abort all ongoing operations
    if (abortController) {
      abortController.abort()
      abortController = null
    }

    // Notify worker about cancellation if it exists
    if (worker) {
      worker.postMessage({ type: 'abort' })
      cleanupWorker()
    }

    // Update progress state
    progress.value = {
      ...progress.value,
      stage: CheckStage.CANCELLED,
      percentage: 0,
      detailedMessage: 'Domain check cancelled'
    }

    isChecking.value = false
  }

  const checkDomains = async (
    domainName: string,
    selectedTLDs: string[]
  ) => {
    // Cancel any existing check
    if (isChecking.value) {
      cancelCheck()
    }

    const { normalizedDomain, sortedTLDs } = normalizeCheckRequest(domainName, selectedTLDs)
    const cachedResults: DomainResult[] = []
    const tldsToCheck = sortedTLDs.filter(tld => {
      const cached = resultCache.get(`${normalizedDomain}${tld}`)
      if (cached) cachedResults.push(cached)
      return !cached
    })

    results.splice(0, results.length, ...cachedResults)
    console.info(`[Domain Check] ${cachedResults.length}/${sortedTLDs.length} results for ${normalizedDomain} served from cache`)

    if (tldsToCheck.length === 0) {
      progress.value = {
        percentage: 100,
        stage: CheckStage.COMPLETE,
        domainsProcessed: sortedTLDs.length,
        totalDomains: sortedTLDs.length,
        detailedMessage: 'All results served from cache'
      }
      return groupedResults.value
    }

    progress.value = {
      percentage: 0,
      stage: CheckStage.PREPARING,
      domainsProcessed: 0,
      totalDomains: tldsToCheck.length
    }
    isChecking.value = true

    // Create new AbortController for this check
    abortController = new AbortController()
    const { signal } = abortController

    try {
      // Add event listener to handle abort events
      signal.addEventListener('abort', () => {
        console.info('[Domain Check] Operation cancelled by user')
      })

      // --- Start of Worker Logic (Now the only path) ---
      cleanupWorker()
      // Ensure Worker constructor exists (though we assume it does)
      if (typeof Worker === 'undefined') {
         console.error('[Domain Check] Web Workers are not supported in this environment. Cannot proceed.');
         isChecking.value = false;
         progress.value = {
            ...progress.value,
            stage: CheckStage.ERROR,
            percentage: 0,
            detailedMessage: 'Web Workers are required but not supported.'
         };
         // Optionally throw an error or return an empty/error state
         // For now, just log and set state.
         return groupedResults.value; // Return current (likely empty) results
      }

      worker = new Worker(new URL('./domainCheck.worker.ts', import.meta.url), { type: 'module' })

      return new Promise<GroupedResults>((resolve, reject) => {
        if (!worker) {
          isChecking.value = false
          reject(new Error('Worker creation failed'))
          return
        }

        // Cancelling is a normal outcome, not a failure: resolve with the
        // partial results. Rejecting here made the page show "The check
        // stopped with an error" on every cancel, and when a new search
        // replaced a running one, that stale error landed on the new search.
        signal.addEventListener('abort', () => {
          if (isChecking.value) {
             cleanupWorker();
             abortController = null;
             isChecking.value = false; // Ensure state is updated
             progress.value = { // Update progress on abort
                ...progress.value,
                stage: CheckStage.CANCELLED,
                percentage: 0,
                detailedMessage: 'Domain check cancelled by user'
             };
             resolve(groupedResults.value);
          }
        });

        worker.onmessage = (event) => {
          // If already aborted, ignore any further messages
          if (signal.aborted) return

          const data = event.data as {
            type: 'progress' | 'error' | 'single_result';
            progress?: number;
            progressState?: Partial<ProgressState>;
            result?: DomainResult;
            message?: string;
            domain?: string;
          };

          switch (data.type) {
            case 'progress':
              if (data.progressState) {
                progress.value = {
                  ...progress.value,
                  ...data.progressState,
                };

                const isBatchComplete =
                  data.progressState.stage === CheckStage.COMPLETE &&
                  progress.value.totalDomains > 0 &&
                  progress.value.domainsProcessed >= progress.value.totalDomains;

                if (isBatchComplete) {
                  isChecking.value = false;
                  cleanupWorker();
                  abortController = null;
                  resolve(groupedResults.value);
                }
                else if (data.progressState.stage === CheckStage.CANCELLED) {
                    isChecking.value = false;
                    cleanupWorker();
                    abortController = null;
                }
                else if (data.progressState.stage === CheckStage.ERROR) {
                    isChecking.value = false;
                    cleanupWorker();
                    abortController = null;
                    reject(new Error(data.progressState.detailedMessage || 'Worker reported an error state'));
                }
              }
              break;
            case 'single_result':
              if (data.result) {
                resultCache.set(data.result);
                const existingIndex = results.findIndex(r => r.domain === data.result!.domain);
                if (existingIndex > -1) {
                  results[existingIndex] = data.result;
                } else {
                  results.push(data.result);
                }
              }
              break;
            case 'error':
              console.error(`[Domain Check Worker] ${data.message || 'Unknown error'}`);

              if (data.domain) {
                console.warn(`[Domain Check Worker] Error checking ${data.domain}, attempting to continue...`);
                progress.value.detailedMessage = `Error checking ${data.domain}`;

                const errorResult: DomainResult = {
                  domain: data.domain,
                  status: DomainAvailabilityStatus.ERROR,
                  error: true,
                  errorMessage: data.message || 'Worker error',
                  errorCategory: ErrorCategory.UNKNOWN,
                  link: generateLink(data.domain, DomainAvailabilityStatus.ERROR),
                  confidenceReasons: [`Worker reported error: ${data.message || 'Unknown'}`],
                  isParkedByNs: false,
                  isParkedByTxt: false
                };

                const existingIndex = results.findIndex(r => r.domain === data.domain);
                if (existingIndex > -1) {
                  results[existingIndex] = errorResult;
                } else {
                  results.push(errorResult);
                }
              } else {
                isChecking.value = false;
                cleanupWorker();
                abortController = null;
                reject(new Error(data.message || 'Unknown worker error'));
              }
              break;
          }
        };

        worker.onerror = (error: ErrorEvent) => {
          console.error('[Domain Check Worker] Error:', error);
          isChecking.value = false;
          cleanupWorker();
          abortController = null;
          reject(new Error('Worker error: ' + (error.message || 'Unknown error')));
        };

        worker.postMessage({
          domainName: normalizedDomain,
          tlds: tldsToCheck,
          concurrencyLimit: concurrency
        })
      })
      // --- End of Worker Logic ---

    } catch (error) {
      // If operation was cancelled by the user, handle accordingly
      if (error instanceof Error && (error.name === 'AbortError' || signal?.aborted)) {
        console.info('[Domain Check] Operation cancelled by user')
        progress.value = {
          ...progress.value,
          stage: CheckStage.CANCELLED,
          detailedMessage: 'Domain check cancelled'
        }
      } else {
        console.error('[Domain Check] Error:', error)
      }
      
      isChecking.value = false
      cleanupWorker()
      abortController = null

      // Only throw non-cancellation errors
      if (!(error instanceof Error && (error.name === 'AbortError' || signal?.aborted))) {
        throw error
      }
      
      return groupedResults.value
    }
  }

  const verifyDomainWithRdap = async (domain: string): Promise<DomainResult | null> => {
    const normalizedDomain = domain.trim().toLowerCase()
    const findIndex = () => results.findIndex(result => result.domain.toLowerCase() === normalizedDomain)
    const existingIndex = findIndex()

    if (existingIndex === -1) return null

    const existingResult = results[existingIndex]
    if (!canRequestRdapVerification(existingResult)) return existingResult

    const cachedEntry = rdapCache.get(normalizedDomain)
    let verification = cachedEntry && Date.now() - cachedEntry.timestamp < RDAP_CACHE_TTL_MS
      ? cachedEntry.verification
      : null

    if (!verification) {
      verification = await checkRdapDomain(existingResult.domain)
      // Transient failures are not cached so a retry really asks the registry.
      if (!isTransientRdapFailure(verification)) {
        rdapCache.set(normalizedDomain, { verification, timestamp: Date.now() })
      }
    }

    const latestIndex = findIndex()
    if (latestIndex === -1) return null

    const updatedResult = applyRdapVerification(results[latestIndex], verification)
    results[latestIndex] = updatedResult
    resultCache.set(updatedResult)

    return updatedResult
  }

  return {
    checkDomains,
    verifyDomainWithRdap,
    cancelCheck,
    results,
    progress,
    isChecking,
    groupedResults,
    statusMessages,
    stageMessages
  }
}

// Remove unnecessary wrapper function since we now default to workers
// export const useDomainCheckWithWorkers = useDomainCheck

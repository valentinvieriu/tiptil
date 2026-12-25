import { computed, ref, watch, type Ref } from 'vue'
import {
  canRequestRdapVerification,
  getRdapRootTld,
  getRdapSupportForRootTlds,
  isTransientRdapFailure,
  type DomainResult,
  type RdapSupport,
} from '~/composables/domain'
import { describeRegistryStop, type RdapSupportState } from '~/utils/resultPresentation'
import { getResultGroup } from '~/utils/resultGroups'
import type { Settings } from '~/composables/useSettings'
import { createRegistryQueue, type AskOutcome } from '~/utils/registryQueue'

// "always" covers later searches as well, "once" only the domains in the question.
export type ConsentAnswer = 'always' | 'once' | 'no'

interface RegistryLookupOptions {
  results: Ref<DomainResult[]>
  find: (domain: string) => DomainResult | undefined
  // DNS is asked about this domain right now.
  isWaiting: (domain: string) => boolean
  settings: Pick<Settings, 'hasRegistryConsent' | 'setRegistryConsent'>
  verify: (domain: string) => Promise<DomainResult | null>
  // The answer about a single name moved its row to another list.
  onMoved: (domain: string) => void
}

/**
 * Registry (RDAP) lookups. Asking a registry reveals the name, the visitor's
 * IP address and the time, so nothing is sent before the visitor agrees.
 */
export const useRegistryLookups = ({ results, find, isWaiting, settings, verify, onMoved }: RegistryLookupOptions) => {
  // --- Which registries offer a lookup ---

  const supportByRootTld = ref<Record<string, RdapSupport>>({})
  const isSupportLoading = ref(false)
  let supportRequestId = 0

  const rootTldKey = computed(() =>
    Array.from(new Set(results.value.map(result => getRdapRootTld(result.domain) ?? '')))
      .filter(Boolean)
      .sort()
      .join(','),
  )

  watch(rootTldKey, async key => {
    if (!key) {
      supportByRootTld.value = {}
      isSupportLoading.value = false
      return
    }

    const missing = key.split(',').filter(rootTld => !supportByRootTld.value[rootTld])
    if (missing.length === 0) return

    const requestId = ++supportRequestId
    isSupportLoading.value = true
    const found = await getRdapSupportForRootTlds(missing)
    if (requestId !== supportRequestId) return

    // A failed bootstrap fetch says nothing about the TLD; leave it unknown so
    // the next result change asks again instead of hiding RDAP for the session.
    const definitive = Object.fromEntries(Object.entries(found).filter(([, support]) => !support.retryable))
    supportByRootTld.value = { ...supportByRootTld.value, ...definitive }
    isSupportLoading.value = false
  })

  const getSupport = (result: DomainResult): RdapSupport | undefined => {
    const rootTld = getRdapRootTld(result.domain)
    return rootTld ? supportByRootTld.value[rootTld] : undefined
  }

  const getSupportState = (result: DomainResult): RdapSupportState => {
    const support = getSupport(result)
    if (support) return support.supported ? 'supported' : 'unsupported'
    return getResultGroup(result) !== 'taken' && isSupportLoading.value ? 'checking' : 'unknown'
  }

  // The registry could still say more about this name, and it offers a lookup.
  const isAskable = (result: DomainResult): boolean =>
    canRequestRdapVerification(result) && getSupport(result)?.supported === true

  const canAsk = (result: DomainResult): boolean => !isWaiting(result.domain) && isAskable(result)

  // --- Consent ---

  const hasConsent = settings.hasRegistryConsent
  // The names the visitor is being asked about right now.
  const pending = ref<string[] | null>(null)
  // The visitor said no to the last question.
  const wasRefused = ref(false)

  // What the consent question says will be sent.
  const pendingCounts = computed(() => {
    const free = (pending.value ?? []).filter(domain => {
      const result = find(domain)
      return result && getResultGroup(result) === 'free'
    }).length
    return { free, unsure: (pending.value?.length ?? 0) - free }
  })

  // --- Lookups ---

  const askingDomains = ref<Set<string>>(new Set())
  // More than one batch can run: an agent can ask while the visitor's runs.
  const batchCount = ref(0)
  const isBatchRunning = computed(() => batchCount.value > 0)
  const isBusy = computed(() => isBatchRunning.value || askingDomains.value.size > 0)
  // Set when a registry server failed before the last batch was through with it.
  const stop = ref<{ servers: number; notAsked: string[] }>({ servers: 0, notAsked: [] })

  const isAsking = (domain: string): boolean => askingDomains.value.has(domain)

  const setAsking = (domain: string, asking: boolean) => {
    const next = new Set(askingDomains.value)
    if (asking) next.add(domain)
    else next.delete(domain)
    askingDomains.value = next
  }

  const ask = async (domain: string): Promise<AskOutcome> => {
    // The row can be settled, or gone, by the time its turn comes.
    const result = find(domain)
    if (!result || !canAsk(result)) return 'skipped'

    setAsking(domain, true)
    try {
      const answered = await verify(domain)
      return isTransientRdapFailure(answered?.rdapVerification) ? 'failed' : 'answered'
    } catch (error) {
      console.error(`[RDAP] Verification failed for ${domain}:`, error)
      return 'failed'
    } finally {
      setAsking(domain, false)
    }
  }

  const queue = createRegistryQueue({ ask })
  // Aborted when a new search starts, so a batch never outlives its search.
  let searchEnd = new AbortController()

  const run = async (domains: string[]) => {
    const { signal } = searchEnd
    const questions = Array.from(new Set(domains)).flatMap(domain => {
      const result = find(domain)
      return result && canAsk(result) && !isAsking(domain)
        ? [{ domain, baseUrl: getSupport(result)?.baseUrl, group: getResultGroup(result) }]
        : []
    })
    const [first] = questions
    if (!first) return

    if (domains.length === 1) {
      // A batch can be busy with the same server; the row shows that it waits.
      setAsking(first.domain, true)
      await queue.run(questions, signal)
      if (signal.aborted) return
      setAsking(first.domain, false)
      const answered = find(first.domain)
      if (answered && getResultGroup(answered) !== first.group) onMoved(first.domain)
      return
    }

    if (batchCount.value === 0) stop.value = { servers: 0, notAsked: [] }
    batchCount.value++
    const { stopped, notAsked } = await queue.run(questions, signal)
    if (signal.aborted) return
    batchCount.value--
    stop.value = {
      servers: stop.value.servers + stopped.length,
      notAsked: [...stop.value.notAsked, ...notAsked],
    }
  }

  /**
   * Asks about these names, or asks the visitor first. Resolves when every
   * answer is in; when the visitor has yet to agree, it resolves at once.
   */
  const request = async (domains: string[]) => {
    if (domains.length === 0) return
    if (hasConsent.value) await run(domains)
    else {
      wasRefused.value = false
      pending.value = domains
    }
  }

  const answerConsent = (answer: ConsentAnswer) => {
    const domains = pending.value
    wasRefused.value = answer === 'no'
    if (answer === 'always') settings.setRegistryConsent(true)
    // Before the question closes, so that the page never looks idle between.
    if (answer !== 'no' && domains) void run(domains)
    pending.value = null
  }

  /** Ends the lookups of the last search. */
  const reset = () => {
    searchEnd.abort()
    searchEnd = new AbortController()
    pending.value = null
    askingDomains.value = new Set()
    batchCount.value = 0
    stop.value = { servers: 0, notAsked: [] }
  }

  // The names a stopped batch left out, as long as they can still be asked.
  const notAsked = computed(() =>
    stop.value.notAsked.filter(domain => {
      const result = find(domain)
      return result && canAsk(result)
    }),
  )

  const notice = computed(() =>
    isBatchRunning.value || notAsked.value.length === 0
      ? null
      : describeRegistryStop(stop.value.servers, notAsked.value),
  )

  return {
    isSupportLoading,
    getSupportState,
    isAskable,
    canAsk,
    hasConsent,
    wasRefused,
    pending,
    pendingCounts,
    answerConsent,
    isAsking,
    isBatchRunning,
    isBusy,
    request,
    reset,
    notAsked,
    notice,
  }
}

export type RegistryLookups = ReturnType<typeof useRegistryLookups>

import { shallowReactive } from 'vue'
import {
  applyRdapVerification,
  canRequestRdapVerification,
  checkRdapDomain,
  isTransientRdapFailure,
  type DomainResult,
  type RdapVerification,
} from '~/composables/domain'
import { createResultCache, type ResultCache } from '~/composables/domain/cache'
import { checkInWorker } from '~/composables/domain/checkInWorker'
import { getResultTone, type BoardTone } from '~/utils/resultPresentation'

const RDAP_CACHE_TTL_MS = 5 * 60 * 1000

export interface CheckOptions {
  signal?: AbortSignal
  // Also about domains that have an answer. "stale": unless that answer is
  // certain and recent. "all": without exception.
  again?: 'stale' | 'all'
}

/** Every answer on the page, by domain, and the checks that bring them. */
export const useNameChecks = ({
  cache = createResultCache(),
  check = checkInWorker,
}: { cache?: ResultCache; check?: typeof checkInWorker } = {}) => {
  const answers = shallowReactive(new Map<string, DomainResult>())
  // Domains that wait for DNS, each with the check that asks about it.
  const waiting = shallowReactive(new Map<string, Promise<void>>())
  const registryAnswers = new Map<string, { verification: RdapVerification; timestamp: number }>()

  const isWaiting = (domain: string): boolean => waiting.has(domain)

  /** The mark a domain gets: "pending" while it is checked, "skipped" when nobody asked. */
  const getTone = (domain: string): BoardTone => {
    if (waiting.has(domain)) return 'pending'
    const result = answers.get(domain)
    return result ? getResultTone(result) : 'skipped'
  }

  const recentRegistryAnswer = (domain: string): RdapVerification | undefined => {
    const known = registryAnswers.get(domain)
    return known && Date.now() - known.timestamp < RDAP_CACHE_TTL_MS ? known.verification : undefined
  }

  // DNS cannot know what the registry said a moment ago, so a new check keeps it.
  const settle = (result: DomainResult): DomainResult => {
    const verification = recentRegistryAnswer(result.domain)
    return verification && canRequestRdapVerification(result) ? applyRdapVerification(result, verification) : result
  }

  /**
   * Checks these domains together. Resolves when every answer is in, also those
   * that another check asked for, or at once when the signal aborts.
   */
  const checkDomains = async (domains: string[], { signal, again }: CheckOptions = {}) => {
    const others = new Set<Promise<void>>()
    const toAsk: string[] = []
    for (const domain of new Set(domains)) {
      const running = waiting.get(domain)
      if (running) others.add(running)
      else if (again || !answers.has(domain)) {
        const cached = again === 'all' ? undefined : cache.get(domain)
        if (cached) answers.set(domain, cached)
        else toAsk.push(domain)
      }
    }

    if (toAsk.length > 0 && !signal?.aborted) {
      let resolve = () => {}
      const run = new Promise<void>(done => (resolve = done))
      const release = () => {
        toAsk.forEach(domain => waiting.get(domain) === run && waiting.delete(domain))
        resolve()
      }
      for (const domain of toAsk) {
        waiting.set(domain, run)
        // A stopped or failed refresh must not pass off the old answer as a new one.
        answers.delete(domain)
        cache.forget(domain)
      }
      // At once, so a new check of the same domains does not wait for this one.
      signal?.addEventListener('abort', release, { once: true })
      try {
        await check(toAsk, {
          signal,
          onResult: fromDns => {
            if (waiting.get(fromDns.domain) !== run) return
            const result = settle({ ...fromDns, checkedAt: Date.now() })
            cache.set(result)
            answers.set(result.domain, result)
            if (waiting.get(result.domain) === run) waiting.delete(result.domain)
          },
        })
      } finally {
        signal?.removeEventListener('abort', release)
        release()
      }
    }

    await Promise.all(others)
  }

  /**
   * Asks the registry about a domain on the page. The caller has the visitor's
   * consent. Returns the answer as it is then, or null for an unknown domain.
   */
  const verify = async (domain: string): Promise<DomainResult | null> => {
    const asked = answers.get(domain)
    if (!asked) return null
    if (!canRequestRdapVerification(asked)) return asked

    let verification = recentRegistryAnswer(domain)
    if (!verification) {
      verification = await checkRdapDomain(domain)
      // Transient failures are not kept, so a retry really asks the registry.
      if (!isTransientRdapFailure(verification)) {
        registryAnswers.set(domain, { verification, timestamp: Date.now() })
      }
    }

    // DNS can settle the name while the registry is answering. Then it no
    // longer needs the answer.
    const latest = answers.get(domain) ?? asked
    if (!canRequestRdapVerification(latest)) return latest

    const updated = applyRdapVerification(latest, verification)
    answers.set(domain, updated)
    // A failed lookup adds nothing to the DNS answer, so the cached one stays
    // as it is. Storing it again would only make the old answer look fresh.
    if (verification.status === 'found' || verification.status === 'not_found') cache.set(updated)
    return updated
  }

  /** Puts back answers from before a reload, each as old as it is. */
  const restore = (results: DomainResult[]) => {
    for (const result of results) {
      answers.set(result.domain, result)
      if (result.checkedAt) cache.set(result, result.checkedAt)
      const verification = result.rdapVerification
      if (verification && !isTransientRdapFailure(verification)) {
        registryAnswers.set(result.domain, { verification, timestamp: Date.parse(verification.checkedAt) })
      }
    }
  }

  return { answers, isWaiting, getTone, checkDomains, verify, restore }
}

export type NameChecks = ReturnType<typeof useNameChecks>

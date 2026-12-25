// Checks domains in the background, so that a long list never freezes the page.
// One worker serves one check: checkInWorker.ts starts it and ends it.
import checkDomainAvailability, { type WildcardTests } from './domain/checker'
import { DomainAvailabilityStatus, generateLink, handleError, type DomainResult } from './domain'
import { ACTIVE_DOH_PROVIDERS } from '../config/appConfig'

export interface DomainCheckRequest {
  // Full domains, such as lumen.io. They can have different names.
  domains: string[]
  // Domains checked at the same time. Most need one or two small queries, and a
  // browser sends them all over one connection per resolver.
  concurrency: number
}

export type DomainCheckMessage =
  | { type: 'result'; result: DomainResult }
  | { type: 'done' }
  | { type: 'error'; message: string }

const post = (message: DomainCheckMessage) => self.postMessage(message)

const describeFault = (domain: string, reason: unknown): DomainResult => {
  const { category, message } = handleError(reason instanceof Error ? reason : new Error(String(reason)))
  return {
    domain,
    status: DomainAvailabilityStatus.ERROR,
    error: true,
    errorCategory: category,
    errorMessage: message,
    link: generateLink(domain, DomainAvailabilityStatus.ERROR),
    confidenceReasons: [`Error during check: ${message}`],
    isParkedByNs: false,
  }
}

self.onmessage = async ({ data: { domains, concurrency } }: MessageEvent<DomainCheckRequest>) => {
  // Shared, so that each ending is tested once.
  const wildcardTests: WildcardTests = new Map()
  const waiting = domains.values()

  const checkInTurn = async () => {
    for (const domain of waiting) {
      const result = await checkDomainAvailability(domain, ACTIVE_DOH_PROVIDERS, undefined, wildcardTests).catch(
        (error: unknown) => describeFault(domain, error),
      )
      post({ type: 'result', result })
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, domains.length) }, checkInTurn))
    post({ type: 'done' })
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}

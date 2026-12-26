import type { DomainCheckMessage, DomainCheckRequest } from '../domainCheck.worker'
import type { DomainResult } from './types'

export interface WorkerCheckOptions {
  onResult: (result: DomainResult) => void
  signal?: AbortSignal
  concurrency?: number
}

/**
 * Checks these domains in a worker of their own, next to any other check.
 * Resolves when every answer is in, or at once when the signal aborts.
 */
export const checkInWorker = (domains: string[], { onResult, signal, concurrency = 25 }: WorkerCheckOptions) =>
  new Promise<void>((resolve, reject) => {
    if (domains.length === 0 || signal?.aborted) return resolve()

    const worker = new Worker(new URL('../domainCheck.worker.ts', import.meta.url), { type: 'module' })
    const finish = (error?: Error) => {
      signal?.removeEventListener('abort', stop)
      worker.terminate()
      if (error) reject(error)
      else resolve()
    }
    const stop = () => finish()
    signal?.addEventListener('abort', stop)

    worker.onmessage = ({ data }: MessageEvent<DomainCheckMessage>) => {
      if (data.type === 'result') onResult(data.result)
      else finish(data.type === 'error' ? new Error(data.message) : undefined)
    }
    worker.onerror = event =>
      finish(new Error(event.message || 'Could not start the DNS check. Check your connection and try again.'))
    worker.postMessage({ domains, concurrency } satisfies DomainCheckRequest)
  })

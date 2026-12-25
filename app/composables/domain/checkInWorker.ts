import { CheckStage, type DomainResult, type ProgressState } from './types'

export interface WorkerCheckOptions {
  onResult: (result: DomainResult) => void
  signal?: AbortSignal
  concurrency?: number
}

type WorkerMessage =
  | { type: 'progress'; progressState: Partial<ProgressState> }
  | { type: 'single_result'; result: DomainResult }
  | { type: 'error'; message: string }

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

    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === 'single_result') return onResult(data.result)
      if (data.type === 'error') return finish(new Error(data.message))
      const { stage, detailedMessage } = data.progressState
      if (stage === CheckStage.COMPLETE) finish()
      else if (stage === CheckStage.ERROR) finish(new Error(detailedMessage || 'The check failed.'))
    }
    worker.onerror = event => finish(new Error(event.message || 'The check failed.'))
    worker.postMessage({ domains, concurrencyLimit: concurrency })
  })

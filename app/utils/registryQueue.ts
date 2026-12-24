/*
 * Asks registries (RDAP) gently. One company often runs one server for many
 * endings, and such a server can block an address for a day after too many
 * requests. So each server gets one question at a time, with a pause between
 * two questions, and a batch stops asking a server that fails once. Different
 * servers are asked side by side, up to a limit.
 *
 * This file knows nothing about the page: it is given a function that asks.
 */

// What became of a question. "skipped" means that nothing was sent, because
// the name no longer needed an answer when its turn came.
export type AskOutcome = 'answered' | 'failed' | 'skipped'

export interface RegistryQuestion {
  domain: string
  // The server's address. Questions for the same host share one line.
  baseUrl?: string
}

export interface QueueReport {
  // Hosts that failed while questions for them were still waiting.
  stopped: string[]
  // The names that were waiting. No request was sent for them.
  notAsked: string[]
}

export interface RegistryQueueOptions {
  ask: (domain: string) => Promise<AskOutcome>
  maxParallel?: number
  pauseMs?: number
  sleep?: (ms: number) => Promise<void>
}

interface Lane {
  // Settles when the server may get its next question.
  ready: Promise<void>
  failures: number
}

/** The host of a registry server. Names without a readable one share a line. */
export const getServerHost = (baseUrl?: string): string => {
  try {
    return new URL(baseUrl ?? '').host
  } catch {
    return ''
  }
}

export const createRegistryQueue = ({
  ask,
  maxParallel = 4,
  pauseMs = 1000,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
}: RegistryQueueOptions) => {
  // Kept between runs, so a single question also waits for a running batch.
  const lanes = new Map<string, Lane>()
  let active = 0
  const waitingForSlot: Array<() => void> = []

  const inSlot = async <T>(task: () => Promise<T>): Promise<T> => {
    if (active < maxParallel) active++
    else await new Promise<void>(resolve => waitingForSlot.push(resolve))

    try {
      return await task()
    } finally {
      // Hand the slot over, or give it back when nobody waits.
      const next = waitingForSlot.shift()
      if (next) next()
      else active--
    }
  }

  const getLane = (host: string): Lane => {
    const lane = lanes.get(host) ?? { ready: Promise.resolve(), failures: 0 }
    lanes.set(host, lane)
    return lane
  }

  const takeTurn = (lane: Lane, domain: string, mayAsk: () => boolean): Promise<AskOutcome | 'held'> => {
    const turn = lane.ready.then(() =>
      inSlot(async () => {
        if (!mayAsk()) return 'held'
        let outcome: AskOutcome
        try {
          outcome = await ask(domain)
        } catch {
          outcome = 'failed'
        }
        if (outcome === 'failed') lane.failures++
        return outcome
      }),
    )
    lane.ready = turn.then(outcome => (outcome === 'answered' || outcome === 'failed' ? sleep(pauseMs) : undefined))
    return turn
  }

  /**
   * Asks about every name, in the given order for each server. Resolves when
   * all are asked or left out. An aborted run sends nothing more.
   */
  const run = async (questions: RegistryQuestion[], signal?: AbortSignal): Promise<QueueReport> => {
    const report: QueueReport = { stopped: [], notAsked: [] }
    const domainsByHost = new Map<string, string[]>()
    for (const { domain, baseUrl } of questions) {
      const host = getServerHost(baseUrl)
      domainsByHost.set(host, [...(domainsByHost.get(host) ?? []), domain])
    }

    const askServer = async (host: string, domains: string[]) => {
      const lane = getLane(host)
      // Counted per server, not per run: a failure that another run met first
      // also stops this one. Read at the first turn, so an old failure does
      // not keep the visitor from asking again.
      let failuresAtStart: number | undefined
      const mayAsk = () => {
        if (signal?.aborted) return false
        failuresAtStart ??= lane.failures
        return lane.failures === failuresAtStart
      }

      for (const [index, domain] of domains.entries()) {
        const outcome = await takeTurn(lane, domain, mayAsk)
        if (signal?.aborted) return
        if (lane.failures === failuresAtStart) continue

        const rest = domains.slice(outcome === 'held' ? index : index + 1)
        if (rest.length > 0) {
          report.stopped.push(host)
          report.notAsked.push(...rest)
        }
        return
      }
    }

    await Promise.all(Array.from(domainsByHost, ([host, domains]) => askServer(host, domains)))
    return report
  }

  return { run }
}

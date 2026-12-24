import type { DomainResult } from '~/composables/domain/types'
import {
  RESULT_TONES,
  TONE_LABELS,
  TONE_MEANING,
  describeResult,
  getExpiryDate,
  getForSaleOffer,
  getRegistryNote,
  getResultAction,
  getResultTone,
  getUnsureCause,
  type RdapSupportState,
  type ResultTone,
} from './resultPresentation'
import { parseUrlRequest, type UrlRequest } from './urlState'

/*
 * WebMCP: the page offers its search to an AI agent in the same browser tab,
 * through document.modelContext (a W3C draft; in Chrome behind
 * chrome://flags/#enable-webmcp-testing). The
 * tools drive the page the visitor sees, so every lookup still runs in the
 * browser and the registry step still asks the visitor first. Nothing here
 * talks to a tiptil server. Documented in public/llms.txt; keep in step.
 */

export type CheckState =
  | 'idle'
  | 'checking'
  | 'verifying'
  | 'awaiting-consent'
  | 'done'
  | 'cancelled'
  | 'error'
  | 'invalid'

export interface PageSnapshot {
  state: CheckState
  label?: string
  tlds: string[]
  results: DomainResult[]
  ignored: string[]
  // Names the last registry batch left out, because their registry did not answer.
  notAsked: string[]
  // Why the last request could not start a check.
  invalidReason?: string
  checkError?: string
  rdapSupport: (result: DomainResult) => RdapSupportState
}

export type VerifyRequest =
  | { status: 'started' | 'awaiting-consent'; domains: string[] }
  | { status: 'nothing-to-verify' }

/** What the page lends the tools. Implemented in pages/index.vue. */
export interface WebMcpHost {
  snapshot: () => PageSnapshot
  /** Starts a search as a link would. Resolves once the check has started or failed to. */
  applyRequest: (request: UrlRequest) => Promise<void>
  /** Asks the registries about these names, through the usual consent step. */
  requestVerify: (domains: string[]) => VerifyRequest
  /** Resolves once the page knows which registries offer a lookup (or at the timeout). */
  registrySupportReady: () => Promise<void>
  /** Domains the registry step can take now: free or unsure, not answered yet, registry offers lookups. */
  verifiable: () => Promise<string[]>
  /** Resolves with the state once it leaves every state in `busy`, or at the timeout. */
  waitWhile: (busy: CheckState[], timeoutMs: number) => Promise<CheckState>
  hasRegistryConsent: () => boolean
}

const GROUP_VALUES = ['popular', 'country', 'modern', 'all'] as const

const CHECK_TIMEOUT_MS = 90_000
// The visitor reads the notice before agreeing; give them time.
const CONSENT_TIMEOUT_MS = 120_000
const VERIFY_TIMEOUT_MS = 60_000

const DNS_CAVEAT =
  'Results come from public DNS, asked from this browser. "free" means DNS strongly suggests nobody registered the name; it does not prove it, because a registration that expired or was switched off can look the same. "confirmed" means the registry (RDAP) has no record either, but the name can still be reserved or cost more than normal. The registrar gives the final answer at checkout.'

/** Turns tool input into the same request a link would make. */
export const buildToolRequest = (input: { name?: unknown; tlds?: unknown; groups?: unknown }): UrlRequest => {
  const params = new URLSearchParams()
  if (typeof input.name === 'string') params.set('name', input.name)
  const join = (value: unknown) =>
    (Array.isArray(value) ? value : typeof value === 'string' ? [value] : [])
      .filter((item): item is string => typeof item === 'string')
      .join(',')
  const tlds = join(input.tlds)
  const groups = join(input.groups)
  if (tlds) params.set('tlds', tlds)
  if (groups) params.set('groups', groups)
  // Agents ask for registry lookups with their own tool, so the visitor sees
  // that step as a separate request.
  return { ...parseUrlRequest(params), verify: false, run: true }
}

export interface ResultSummary {
  domain: string
  status: ResultTone
  label: string
  reason: string
  // Only for "unclear": why DNS could not decide.
  unsure_cause?: ReturnType<typeof getUnsureCause>
  registry?: {
    lookup: RdapSupportState
    answer?: string
    // Only for "expiring", and "taken" on hold.
    phase?: string
    // A day, such as "2026-12-03".
    expiry_date?: string
    // The registry's own words, for "reserved".
    note?: string
  }
  // The owner's own words and link, for "forsale". Not checked by tiptil.
  for_sale?: { price?: string; text?: string; url?: string }
  next_step?: { label: string; url: string }
}

export const summarizeResult = (result: DomainResult, rdapSupport: RdapSupportState): ResultSummary => {
  const status = getResultTone(result)
  const action = getResultAction(result)
  const summary: ResultSummary = {
    domain: result.domain,
    status,
    label: TONE_LABELS[status],
    reason: describeResult(result, rdapSupport),
  }
  if (status === 'unclear') summary.unsure_cause = getUnsureCause(result)

  const verification = result.rdapVerification
  if (status === 'free' || status === 'unclear' || verification) {
    const expiry = getExpiryDate(result)?.toISOString().slice(0, 10)
    const note = getRegistryNote(result)
    summary.registry = {
      lookup: rdapSupport,
      ...(verification ? { answer: verification.status } : {}),
      ...(verification?.phase ? { phase: verification.phase } : {}),
      ...(expiry ? { expiry_date: expiry } : {}),
      ...(note ? { note } : {}),
    }
  }

  const offer = getForSaleOffer(result)
  if (offer) summary.for_sale = offer
  if (action.href) summary.next_step = { label: action.label, url: action.href }
  return summary
}

const STATE_NOTES: Record<CheckState, string> = {
  idle: 'No search yet. Call check_domains.',
  checking: 'The check is still running. Call get_results again in a few seconds.',
  verifying: 'The registry lookups are still running. Call get_results again in a few seconds.',
  'awaiting-consent': 'The page waits for the visitor to agree to the registry lookups.',
  done: 'All results are in.',
  cancelled: 'The visitor stopped the check. Some endings were not checked.',
  error: 'The check stopped with an error.',
  invalid: 'The request could not start a check.',
}

const REGISTRY_STOPPED_NOTE =
  'A registry did not answer, so the page stopped asking it. It may limit requests, and can block an address for a day. These names were not asked and keep their status. Do not ask again at once.'

export interface Report {
  state: CheckState
  note: string
  name?: string
  checked?: number
  requested?: number
  counts?: Partial<Record<ResultTone, number>>
  results?: ResultSummary[]
  ignored?: string[]
  // Set when a registry failed before every name was asked.
  registry_stopped?: { not_asked: string[]; note: string }
  // What each status in the results means.
  statuses?: Partial<Record<ResultTone, string>>
  caveat?: string
}

export const buildReport = (
  snapshot: PageSnapshot,
  options: { statuses?: ResultTone[]; domains?: string[] } = {},
): Report => {
  // Results still on the page belong to the previous search, not this request.
  if (snapshot.state === 'invalid') {
    return {
      state: snapshot.state,
      note: [STATE_NOTES.invalid, snapshot.invalidReason].filter(Boolean).join(' '),
      ...(snapshot.ignored.length ? { ignored: snapshot.ignored } : {}),
    }
  }
  const wanted = options.statuses?.length ? new Set(options.statuses) : null
  const only = options.domains?.length ? new Set(options.domains) : null
  const counts: Partial<Record<ResultTone, number>> = {}
  const results: ResultSummary[] = []

  for (const result of snapshot.results) {
    const summary = summarizeResult(result, snapshot.rdapSupport(result))
    counts[summary.status] = (counts[summary.status] ?? 0) + 1
    if (wanted && !wanted.has(summary.status)) continue
    if (only && !only.has(summary.domain)) continue
    results.push(summary)
  }

  // Free names first, then the ones worth a look, then the rest.
  results.sort(
    (a, b) => RESULT_TONES.indexOf(a.status) - RESULT_TONES.indexOf(b.status) || a.domain.localeCompare(b.domain),
  )

  const present = Object.keys(counts) as ResultTone[]
  return {
    state: snapshot.state,
    note:
      snapshot.state === 'error' && snapshot.checkError
        ? `${STATE_NOTES.error} ${snapshot.checkError}`
        : STATE_NOTES[snapshot.state],
    ...(snapshot.label ? { name: snapshot.label } : {}),
    checked: snapshot.results.length,
    requested: snapshot.tlds.length,
    counts,
    results,
    ...(snapshot.ignored.length ? { ignored: snapshot.ignored } : {}),
    ...(snapshot.notAsked.length
      ? { registry_stopped: { not_asked: snapshot.notAsked, note: REGISTRY_STOPPED_NOTE } }
      : {}),
    statuses: Object.fromEntries(present.map(status => [status, TONE_MEANING[status]])),
    caveat: DNS_CAVEAT,
  }
}

// --- Tools -----------------------------------------------------------------

// The browser hands the returned object to the agent as JSON, so tools return
// plain data. `ok: false` marks a request the page could not carry out.
type ToolResult = { ok: boolean } & Record<string, unknown>

const reply = (payload: object, isError = false): ToolResult => ({ ok: !isError, ...payload })

interface ToolClient {
  requestUserInteraction?: (callback: () => Promise<unknown>) => Promise<unknown>
}

export interface WebMcpTool {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean }
  execute: (input: Record<string, unknown>, client?: ToolClient) => Promise<ToolResult>
}

const stringList = (description: string, items: Record<string, unknown> = { type: 'string' }) => ({
  type: 'array',
  items,
  description,
})

// Results can hold text that a domain owner or a registry wrote (for_sale,
// registry.note), so every tool marks its content as untrusted.
export const createTools = (host: WebMcpHost): WebMcpTool[] => [
  {
    name: 'check_domains',
    title: 'Check domain names',
    description:
      'Check which domains with a name are still free, in this browser tab, using public DNS. ' +
      'Give a name ("lumen") with endings and/or groups, or a full domain ("lumen.ai") alone. ' +
      'With a bare name and no endings, the endings the visitor selected last time are used. ' +
      'Replaces the search on the page and waits for the results (up to 90 seconds). ' +
      'DNS suggests but cannot prove a domain is free; use verify_with_registry to confirm names.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description:
            'A name such as "lumen", or a full domain such as "lumen.ai". Letters a to z, digits and hyphens, 2 to 63 characters.',
        },
        tlds: stringList(
          'Endings to check, with or without the dot: ["com", ".io", "co.uk"]. Where a registry sells names one level down, "br" checks com.br.',
        ),
        groups: stringList('Groups of endings: popular (18), country (105), modern (20), or all.', {
          type: 'string',
          enum: GROUP_VALUES,
        }),
      },
      required: ['name'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: async input => {
      const request = buildToolRequest(input)
      if (!request.name) return reply({ state: 'invalid', note: 'Give a name, such as "lumen" or "lumen.ai".' }, true)
      await host.applyRequest(request)
      await host.waitWhile(['checking'], CHECK_TIMEOUT_MS)
      // So each free or unsure name says whether its registry can answer for it.
      await host.registrySupportReady()
      const report = buildReport(host.snapshot())
      return reply(report, report.state === 'invalid' || report.state === 'error')
    },
  },
  {
    name: 'get_results',
    title: 'Read the results',
    description:
      'Read the results of the current search on the page, whether an agent or the visitor started it. ' +
      'Use it to poll while state is "checking" or "verifying".',
    inputSchema: {
      type: 'object',
      properties: {
        statuses: stringList(
          'Return only these statuses, such as ["free", "confirmed"]. Counts always cover every result.',
          { type: 'string', enum: [...RESULT_TONES] },
        ),
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: async input => {
      const statuses = Array.isArray(input.statuses)
        ? input.statuses.filter((status): status is ResultTone => RESULT_TONES.includes(status as ResultTone))
        : undefined
      return reply(buildReport(host.snapshot(), { statuses }))
    },
  },
  {
    name: 'verify_with_registry',
    title: 'Confirm names with the registry',
    description:
      'Ask the registries (RDAP) whether names that DNS shows as free, or cannot decide ("unclear"), are really unregistered. ' +
      'This leaves the browser: the registry can log the name, the IP address and the time, so the page asks the visitor to agree first ' +
      '(once per device) and waits up to 2 minutes for them. Only free and unclear names whose registry offers lookups can be asked. ' +
      'A name becomes "confirmed", "taken", "expiring" (its registration ended, but it is not free yet) or "reserved" (the registry does not sell it). ' +
      'The page asks each registry server about one name at a time, so many names take a while: call get_results while state is "verifying". ' +
      'If a registry does not answer, the name keeps its DNS status, and the page asks that registry no more in this batch. It may limit requests, so ask again later, not at once.',
    inputSchema: {
      type: 'object',
      properties: {
        domains: stringList(
          'Free or unclear domains to ask about, such as ["lumen.io"]. Leave out to ask about every such name on the page.',
        ),
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, untrustedContentHint: true },
    execute: async (input, client) => {
      const asked = Array.isArray(input.domains)
        ? input.domains
            .filter((domain): domain is string => typeof domain === 'string')
            .map(domain => domain.trim().toLowerCase())
        : []
      const state = host.snapshot().state
      if (state === 'checking' || state === 'idle' || state === 'invalid') {
        return reply({ state, note: `${STATE_NOTES[state]} Registry lookups need a finished check.` }, true)
      }

      const verifiable = new Set(await host.verifiable())
      const domains = asked.length ? asked.filter(domain => verifiable.has(domain)) : [...verifiable]
      const skipped = asked.filter(domain => !verifiable.has(domain))
      const request = host.requestVerify(domains)
      if (request.status === 'nothing-to-verify') {
        return reply({
          ...buildReport(host.snapshot(), { domains: asked.length ? asked : undefined }),
          note: 'No name here can be asked: DNS or the registry already settled each one, or its registry offers no lookup from a browser.',
        })
      }

      if (request.status === 'awaiting-consent') {
        const waitForConsent = () => host.waitWhile(['awaiting-consent'], CONSENT_TIMEOUT_MS)
        // Tells the browser the visitor has to act, where it supports that.
        if (typeof client?.requestUserInteraction === 'function') {
          await client.requestUserInteraction(waitForConsent)
        } else {
          await waitForConsent()
        }
        if (host.snapshot().state === 'awaiting-consent') {
          return reply({
            state: 'awaiting-consent',
            note: 'The visitor has not answered the registry notice yet. Call get_results later.',
          })
        }
        if (!host.hasRegistryConsent()) {
          return reply(
            {
              state: host.snapshot().state,
              note: 'The visitor did not agree to the registry lookups. No registry was contacted.',
            },
            true,
          )
        }
      }

      await host.waitWhile(['verifying'], VERIFY_TIMEOUT_MS)
      return reply({
        ...buildReport(host.snapshot(), { domains: request.domains }),
        ...(skipped.length
          ? {
              not_asked: skipped,
              not_asked_note:
                'Not on the page, already settled by DNS or the registry, or the registry offers no lookup.',
            }
          : {}),
      })
    },
  },
]

// --- Registration -------------------------------------------------------------

type Registration = { unregister?: () => void } | void

interface ModelContext {
  registerTool?: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => Registration | Promise<Registration>
  unregisterTool?: (name: string) => void
  provideContext?: (context: { tools: WebMcpTool[] }) => void
  clearContext?: () => void
}

/**
 * - unsupported: the browser has no navigator.modelContext.
 * - registered: every tool is registered.
 * - partial: some tools failed; the console says which and why.
 * - failed: no tool could be registered; the console says why.
 */
export type WebMcpStatus = 'unsupported' | 'registered' | 'partial' | 'failed'

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as PromiseLike<unknown> | undefined)?.then === 'function'

/**
 * Registers the tools when the browser offers WebMCP (document.modelContext,
 * or navigator.modelContext in older drafts), and returns a cleanup.
 * The draft API has changed shape; this accepts per-tool registerTool (sync or
 * async, with an AbortSignal, a handle, or unregisterTool to remove it) and
 * provideContext. Each tool registers on its own, so one failure does not
 * hide the others, and every failure is logged.
 */
export const registerWebMcpTools = (
  host: WebMcpHost,
  scope: unknown = globalThis,
  onStatus: (status: WebMcpStatus) => void = () => {},
): (() => void) => {
  // Chrome exposes document.modelContext; earlier drafts used navigator.
  const where = scope as
    | { document?: { modelContext?: ModelContext }; navigator?: { modelContext?: ModelContext } }
    | undefined
  const modelContext = where?.document?.modelContext ?? where?.navigator?.modelContext
  if (!modelContext) {
    onStatus('unsupported')
    return () => {}
  }
  const tools = createTools(host)
  const fail = (what: string, error: unknown) => console.warn(`[WebMCP] Could not register ${what}:`, error)

  const viaProvideContext = () => {
    try {
      modelContext.provideContext!({ tools })
      onStatus('registered')
      return () => {
        try {
          modelContext.clearContext?.()
        } catch {
          // Nothing to clear.
        }
      }
    } catch (error) {
      fail('tools with provideContext', error)
      onStatus('failed')
      return () => {}
    }
  }

  if (typeof modelContext.registerTool !== 'function') {
    if (typeof modelContext.provideContext === 'function') return viaProvideContext()
    fail('tools', new Error('navigator.modelContext has neither registerTool nor provideContext'))
    onStatus('failed')
    return () => {}
  }

  const controller = new AbortController()
  const handles: Registration[] = []

  const registerOne = (tool: WebMcpTool, index: number): boolean | Promise<boolean> => {
    let result: Registration | Promise<Registration>
    try {
      result = modelContext.registerTool!(tool, { signal: controller.signal })
    } catch (error) {
      fail(`"${tool.name}"`, error)
      return false
    }
    if (!isThenable(result)) {
      handles[index] = result
      return true
    }
    return Promise.resolve(result).then(
      handle => {
        handles[index] = handle
        return true
      },
      error => {
        fail(`"${tool.name}"`, error)
        return false
      },
    )
  }

  const outcomes = tools.map(registerOne)
  const report = (ok: boolean[]) => {
    const count = ok.filter(Boolean).length
    onStatus(count === tools.length ? 'registered' : count > 0 ? 'partial' : 'failed')
  }
  if (outcomes.some(isThenable)) void Promise.all(outcomes.map(outcome => Promise.resolve(outcome))).then(report)
  else report(outcomes as boolean[])

  return () => {
    controller.abort()
    tools.forEach((tool, index) => {
      try {
        const handle = handles[index]
        if (handle && typeof handle.unregister === 'function') handle.unregister()
        else modelContext.unregisterTool?.(tool.name)
      } catch {
        // Already removed by the signal, or never registered.
      }
    })
  }
}

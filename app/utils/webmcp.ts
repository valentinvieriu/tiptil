import type { DomainResult } from '~/composables/domain/types'
import type { CompareOutcome, NameIdea } from '~/composables/useNameSheet'
import { MAX_COMPARED_ENDINGS, MAX_COMPARED_NAMES } from '~/config/appConfig'
import {
  RESULT_TONES,
  TLD_GROUPS,
  TONE_LABELS,
  TONE_MEANING,
  describeResult,
  getExpiryDate,
  getForSaleOffer,
  getRegistryNote,
  getResultAction,
  getResultTone,
  getUnsureCause,
  hasNoLookup,
  type ResultTone,
} from './resultPresentation'
import { parseUrlRequest, type UrlRequest } from './urlState'

/*
 * The tools of the page, for an AI agent. An agent in the browser reaches them
 * through WebMCP: document.modelContext, a W3C draft; in Chrome behind
 * chrome://flags/#enable-webmcp-testing. The visitor's own AI model gets the
 * same list (app/assistant/tools.ts). The tools drive the page the visitor
 * sees, so every lookup still runs in the browser and the registry step still
 * asks the visitor first. Nothing here talks to a tiptil server. Documented in public/llms.txt; keep in step.
 */

export type CheckState =
  | 'idle'
  | 'checking'
  | 'verifying'
  | 'awaiting-consent'
  | 'partial'
  | 'done'
  | 'cancelled'
  | 'error'
  | 'invalid'

export interface PageSnapshot {
  state: CheckState
  // The names of the last search. Empty before the first one.
  names: string[]
  // All selected combinations, including those a staged check skipped.
  requested: number
  unchecked?: number
  results: DomainResult[]
  // Answers about every other name on the page.
  compared: DomainResult[]
  ignored: string[]
  // Names the last registry batch left out, because their registry did not answer.
  notAsked: string[]
  // Why the last request could not start a check.
  invalidReason?: string
  checkError?: string
}

export type VerifyRequest =
  | { status: 'started' | 'awaiting-consent'; domains: string[] }
  | { status: 'nothing-to-verify' }

/** What the page lends the tools. Implemented in composables/useWebMcp.ts. */
export interface WebMcpHost {
  snapshot: () => PageSnapshot
  /** Starts a search as a link would. Resolves once the check has started or failed to. */
  applyRequest: (request: UrlRequest) => Promise<void>
  /** Asks the registries about these names, through the usual consent step. */
  requestVerify: (domains: string[]) => VerifyRequest
  /**
   * Domains the registry step can take now: free or unsure, not answered yet, registry offers lookups.
   * Those of the search come first; the compared names are in the second list.
   */
  verifiable: () => { searched: string[]; compared: string[] }
  /** Resolves with the state once it leaves every state in `busy`, or at the timeout. */
  waitWhile: (busy: CheckState[], timeoutMs: number) => Promise<CheckState>
  /** Whether the visitor said no to the last question about registry lookups. */
  wasRegistryRefused: () => boolean
  /** Shows these names side by side, each checked with the same endings. */
  compareNames: (names: NameIdea[], endings: string[], signal?: AbortSignal) => Promise<CompareOutcome>
  /** The endings to compare with when a request names none. */
  comparedEndings: () => string[]
  /** Saves these domains on this device. Returns the ones the page knows, and so could save. */
  saveDomains: (domains: string[]) => string[]
}

const GROUP_VALUES = ['popular', 'country', 'modern', 'all'] as const

const GROUP_SIZES = TLD_GROUPS.map(({ key, tlds }) => `${key} (${tlds.length})`).join(', ')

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
    lookup: 'supported' | 'unsupported'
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

export const summarizeResult = (result: DomainResult): ResultSummary => {
  const status = getResultTone(result)
  const action = getResultAction(result)
  const summary: ResultSummary = {
    domain: result.domain,
    status,
    label: TONE_LABELS[status],
    reason: describeResult(result),
  }
  if (status === 'unclear') summary.unsure_cause = getUnsureCause(result)

  const verification = result.rdapVerification
  if (status === 'free' || status === 'unclear' || verification) {
    const expiry = getExpiryDate(result)?.toISOString().slice(0, 10)
    const note = getRegistryNote(result)
    summary.registry = {
      lookup: hasNoLookup(result) ? 'unsupported' : 'supported',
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
  partial: 'Some domains have not been checked. Run the search again to include every selected ending.',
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
  // Set in place of `name` when the search was for a list.
  names?: string[]
  checked?: number
  requested?: number
  unchecked?: number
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

  // A request for certain domains can mean compared names as well.
  const searched = new Set(snapshot.results.map(result => result.domain))
  const compared = only ? snapshot.compared.filter(({ domain }) => only.has(domain) && !searched.has(domain)) : []

  for (const result of [...snapshot.results, ...compared]) {
    const summary = summarizeResult(result)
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
    ...(snapshot.names.length > 1 ? { names: snapshot.names } : snapshot.names[0] ? { name: snapshot.names[0] } : {}),
    checked: snapshot.results.length,
    requested: snapshot.requested,
    unchecked: snapshot.unchecked ?? Math.max(0, snapshot.requested - snapshot.results.length),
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

export interface ComparisonReport {
  endings: string[]
  // Domains by what one can do with them, for each name.
  names: Array<{ name: string } & Partial<Record<'free' | 'unsure' | 'for_sale_or_parked' | 'taken', string[]>>>
  // No name here has a free ending left.
  all_taken?: true
  not_valid?: CompareOutcome['invalid']
  ignored?: string[]
  note: string
}

/** The compared names, short enough for a model to read many of them. */
export const buildComparison = (outcome: CompareOutcome, compared: DomainResult[]): ComparisonReport => {
  const byDomain = new Map(compared.map(result => [result.domain, result]))
  const names = outcome.labels.map(name => {
    const row: ComparisonReport['names'][number] = { name }
    for (const ending of outcome.endings) {
      const result = byDomain.get(`${name}${ending}`)
      const tone = result ? getResultTone(result) : 'error'
      const key =
        tone === 'free' || tone === 'confirmed'
          ? 'free'
          : tone === 'unclear' || tone === 'error'
            ? 'unsure'
            : tone === 'forsale' || tone === 'parked'
              ? 'for_sale_or_parked'
              : 'taken'
      row[key] = [...(row[key] ?? []), ending]
    }
    return row
  })
  return {
    endings: outcome.endings,
    names,
    ...(names.length && names.every(row => !row.free && !row.unsure) ? { all_taken: true as const } : {}),
    ...(outcome.invalid.length ? { not_valid: outcome.invalid } : {}),
    ...(outcome.ignored.length ? { ignored: outcome.ignored } : {}),
    note: '"free" is likely, not certain: DNS has no record of the domain. verify_with_registry can confirm it. No tool knows the price.',
  }
}

// --- Tools -----------------------------------------------------------------

// The browser hands the returned object to the agent as JSON, so tools return
// plain data. `ok: false` marks a request the page could not carry out.
type ToolResult = { ok: boolean } & Record<string, unknown>

const reply = (payload: object, isError = false): ToolResult => ({ ok: !isError, ...payload })

interface ToolClient {
  requestUserInteraction?: (callback: () => Promise<unknown>) => Promise<unknown>
  // Aborts when the caller no longer wants the answer.
  signal?: AbortSignal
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
    name: 'compare_names',
    title: 'Compare names',
    description:
      `Check up to ${MAX_COMPARED_NAMES} different names at once with the same few endings, and show them side by side on the page. ` +
      "Use it to find out which of your name ideas are still free. The visitor's own search stays as it is. " +
      'Returns the free, unsure and taken endings of each name. Uses public DNS from this browser tab.',
    inputSchema: {
      type: 'object',
      properties: {
        names: {
          type: 'array',
          maxItems: MAX_COMPARED_NAMES,
          description: 'The names, without an ending.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Such as "lumen". Letters a to z, digits and hyphens.' },
              why: { type: 'string', description: 'Why it fits, in a few words. The page shows it.' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        endings: stringList(
          `Up to ${MAX_COMPARED_ENDINGS} endings, such as [".com", ".io"]. Leave out to use the ones the visitor compares with.`,
        ),
      },
      required: ['names'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: async (input, client) => {
      const names = (Array.isArray(input.names) ? input.names : [])
        // A model can send plain strings in spite of the schema.
        .map(item => (typeof item === 'string' ? { name: item } : item))
        .filter((item): item is NameIdea => typeof item?.name === 'string')
        .map(({ name, why }) => ({ name, why: typeof why === 'string' ? why : undefined }))
      const asked = Array.isArray(input.endings)
        ? input.endings.filter((ending): ending is string => typeof ending === 'string')
        : []
      if (names.length === 0) return reply({ note: 'Give at least one name, such as [{ "name": "lumen" }].' }, true)

      const outcome = await host.compareNames(names, asked.length ? asked : host.comparedEndings(), client?.signal)
      const { results, compared } = host.snapshot()
      const report = buildComparison(outcome, [...results, ...compared])
      return reply(report, outcome.labels.length === 0)
    },
  },
  {
    name: 'check_domains',
    title: 'Check domain names',
    description:
      'Check which domains with a name are still free, in this browser tab, using public DNS. ' +
      'Give a name ("lumen") with endings and/or groups, or a full domain ("lumen.ai") alone. ' +
      'With a bare name and no endings, the endings the visitor selected last time are used. ' +
      'Becomes the search on the page and waits for the results (up to 90 seconds). The names from before stay on the sheet. ' +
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
        groups: stringList(`Groups of endings: ${GROUP_SIZES}, or all.`, {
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
      const report = buildReport(host.snapshot())
      return reply(report, report.state === 'invalid' || report.state === 'error')
    },
  },
  {
    name: 'get_results',
    title: 'Read the results',
    description:
      'Read the results of the last search on the page, whether an agent or the visitor started it. ' +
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
      'This leaves the browser: the registry can log the name, the IP address and the time, so the page asks the visitor first, ' +
      'unless they agreed for good, and waits up to 2 minutes for them. After that, the page asks about the first free and unclear names of each search by itself. Only free and unclear names whose registry offers lookups can be asked. ' +
      'A name becomes "confirmed", "taken", "expiring" (its registration ended, but it is not free yet) or "reserved" (the registry does not sell it). ' +
      'The page asks each registry server about one name at a time, so many names take a while: call get_results while state is "verifying". ' +
      'If a registry does not answer, the name keeps its DNS status, and the page asks that registry no more in this batch. It may limit requests, so ask again later, not at once. ' +
      'Compared names can be asked as well, when you list their domains.',
    inputSchema: {
      type: 'object',
      properties: {
        domains: stringList(
          'Free or unclear domains to ask about, such as ["lumen.io"]. Leave out to ask about every such name of the last search.',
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
      const hasCompared = asked.length > 0 && host.snapshot().compared.length > 0
      if (state === 'checking' || ((state === 'idle' || state === 'invalid') && !hasCompared)) {
        return reply({ state, note: `${STATE_NOTES[state]} Registry lookups need a finished check.` }, true)
      }

      const { searched, compared } = host.verifiable()
      const verifiable = new Set(asked.length ? [...searched, ...compared] : searched)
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
        if (host.wasRegistryRefused()) {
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
  {
    name: 'save_domains',
    title: 'Save domains',
    description:
      'Save domains to the list "Saved" on the page, which stays on this device. Only domains that the page has checked can be saved. ' +
      'Save what the visitor chose or asked you to keep, not every free name.',
    inputSchema: {
      type: 'object',
      properties: { domains: stringList('Full domains, such as ["lumen.io"].') },
      required: ['domains'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, untrustedContentHint: true },
    execute: async input => {
      const asked = (Array.isArray(input.domains) ? input.domains : [])
        .filter((domain): domain is string => typeof domain === 'string')
        .map(domain => domain.trim().toLowerCase())
      const saved = host.saveDomains(asked)
      const unknown = asked.filter(domain => !saved.includes(domain))
      return reply(
        { saved, ...(unknown.length ? { not_saved: unknown, note: 'The page has not checked these domains.' } : {}) },
        saved.length === 0,
      )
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

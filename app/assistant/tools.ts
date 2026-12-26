import { dynamicTool, jsonSchema, type ToolSet } from 'ai'
import { createWebMcpHost, type HostOptions } from '~/composables/useWebMcp'
import type { SearchSession } from '~/composables/useSearchSession'
import { MAX_AUTO_REGISTRY_LOOKUPS } from '~/config/appConfig'
import { createTools, type ComparisonReport, type ResultSummary, type WebMcpTool } from '~/utils/webmcp'

// A longer reply would push the start of the conversation out of the model's memory.
const MAX_REPLY_CHARS = 12_000

/**
 * What the model gets to read about one domain. Text by a domain's owner or a
 * registry stays out: it could hold instructions, and the page shows it anyway.
 */
const trimResult = ({ domain, status, unsure_cause, registry }: ResultSummary) => ({
  domain,
  status,
  ...(unsure_cause ? { unsure_cause } : {}),
  ...(registry ? { registry_lookup: registry.answer ?? registry.lookup } : {}),
  ...(registry?.phase ? { phase: registry.phase } : {}),
})

/** A tool's reply without what a model does not need: links, evidence and text by strangers. */
export const trimReply = (reply: Record<string, unknown>): Record<string, unknown> => {
  const { results, caveat: _caveat, ...rest } = reply
  if (!Array.isArray(results)) return rest

  const summaries = results as ResultSummary[]
  const isTaken = ({ status }: ResultSummary) => status === 'taken' || status === 'parked' || status === 'reserved'
  const taken = summaries.filter(isTaken).map(({ domain }) => domain)
  return {
    ...rest,
    results: summaries.filter(summary => !isTaken(summary)).map(trimResult),
    ...(taken.length ? { taken_or_reserved: taken } : {}),
  }
}

/** Keeps one answer from asking the registries too often, whatever the model tries. */
const limitLookups = (tool: WebMcpTool): WebMcpTool => {
  let left = MAX_AUTO_REGISTRY_LOOKUPS
  return {
    ...tool,
    description: `${tool.description} Give the domains. You can ask about ${MAX_AUTO_REGISTRY_LOOKUPS} in one answer.`,
    execute: async (input, client) => {
      const domains = Array.isArray(input.domains) ? input.domains : []
      if (domains.length === 0) return { ok: false, note: 'List the domains to ask about.' }
      if (domains.length > left) {
        return {
          ok: false,
          note: `Too many lookups. You can ask about ${left} more in this answer. No registry was asked.`,
        }
      }
      left -= domains.length
      return tool.execute(input, client)
    },
  }
}

// One budget for the whole answer, including parallel tool calls. Names
// without a free or unsure ending can be replaced in the next round.
const limitSuggestions = (tool: WebMcpTool, limit: number): WebMcpTool => {
  let remaining = limit
  return {
    ...tool,
    execute: async (input, client) => {
      if (!remaining) return { ok: false, note: 'You have enough names. Give your recommendation now.' }
      const names = Array.isArray(input.names) ? input.names.slice(0, remaining) : []
      remaining -= names.length
      try {
        const reply = await tool.execute({ ...input, names }, client)
        const rows = reply.names as ComparisonReport['names'] | undefined
        remaining += names.length - (rows?.filter(row => row.free || row.unsure).length ?? 0)
        return { ...reply, suggestions_remaining: remaining }
      } catch (error) {
        remaining += names.length
        throw error
      }
    },
  }
}

const describeForModel = (reply: unknown): unknown => {
  // Also turns Vue's reactive objects into plain ones, which can be copied.
  const text = JSON.stringify(reply ?? null)
  return text.length > MAX_REPLY_CHARS ? { cut_off: true, start: text.slice(0, MAX_REPLY_CHARS) } : JSON.parse(text)
}

/**
 * The page's tools, for the visitor's own AI model: the same ones that an agent
 * in the browser gets through WebMCP. Made anew for each search.
 */
export const createAssistantTools = (session: SearchSession, options: HostOptions, limit?: number): ToolSet => {
  const tools: ToolSet = {}

  for (const siteTool of createTools(createWebMcpHost(session, options))) {
    let tool = siteTool
    if (tool.name === 'verify_with_registry') tool = limitLookups(tool)
    if (tool.name === 'compare_names' && limit) tool = limitSuggestions(tool, limit)
    tools[tool.name] = dynamicTool({
      description: tool.description,
      inputSchema: jsonSchema(tool.inputSchema),
      execute: async (input, { abortSignal }) =>
        describeForModel(trimReply(await tool.execute(input as Record<string, unknown>, { signal: abortSignal }))),
    })
  }

  return tools
}

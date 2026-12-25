import type { AgentAction } from '@ui-sdk/vue/agent'
import { nextTick, onMounted, onUnmounted, watch } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import type { NamesBlock } from '~/composables/useNameSheet'
import type { SearchSession } from '~/composables/useSearchSession'
import { registerWebMcpTools, type WebMcpHost } from '~/utils/webmcp'

const until = (done: () => boolean, timeoutMs: number) =>
  new Promise<void>(resolve => {
    if (done()) return resolve()
    let stop = () => {}
    const timer = setTimeout(() => {
      stop()
      resolve()
    }, timeoutMs)
    stop = watch(done, value => {
      if (!value) return
      clearTimeout(timer)
      stop()
      resolve()
    })
  })

export interface HostOptions {
  // Where compared names go, for the page's own AI model.
  block?: NamesBlock
  group?: (label: string) => string
}

/** What the search lends the WebMCP tools in utils/webmcp.ts. */
export const createWebMcpHost = (session: SearchSession, { block, group }: HostOptions = {}): WebMcpHost => {
  const { view, lookups, sheet, checks } = session

  // Every other answer on the page.
  const others = () => {
    const inFocus = new Set(session.results.value.map(result => result.domain))
    return Array.from(checks.answers.values()).filter(({ domain }) => !inFocus.has(domain))
  }

  const registrySupportReady = async () => {
    // Which registries offer a lookup is fetched once results arrive.
    await nextTick()
    await until(() => !lookups.isSupportLoading.value, 10_000)
  }

  return {
    snapshot: () => ({
      state: session.state.value,
      label: session.requested.value?.label,
      tlds: session.requested.value?.tlds ?? [],
      results: session.results.value,
      compared: others(),
      ignored: session.linkIgnored.value,
      notAsked: lookups.notAsked.value,
      invalidReason: session.linkProblem.value,
      checkError: session.checkError.value || undefined,
      rdapSupport: lookups.getSupportState,
    }),
    applyRequest: async request => {
      session.openLink(request)
      await nextTick()
    },
    registrySupportReady,
    verifiable: async () => {
      await registrySupportReady()
      const askable = (results: DomainResult[]) => results.filter(lookups.canAsk).map(result => result.domain)
      return { searched: askable(session.results.value), compared: askable(others()) }
    },
    requestVerify: domains => {
      if (domains.length === 0) return { status: 'nothing-to-verify' }
      // The visitor decides with the names in view.
      if (!lookups.hasConsent.value) view.clearFilters()
      void lookups.request(domains)
      return { status: lookups.pending.value ? 'awaiting-consent' : 'started', domains }
    },
    waitWhile: async (busy, timeoutMs) => {
      await until(() => !busy.includes(session.state.value), timeoutMs)
      return session.state.value
    },
    wasRegistryRefused: () => lookups.wasRefused.value,
    compareNames: (names, endings, signal) => sheet.compare(names, endings, { signal, block, group }),
    comparedEndings: sheet.firstEndings,
    saveDomains: domains => {
      const found = domains.filter(domain => checks.answers.has(domain))
      found.forEach(domain => session.setSaved(domain, true))
      return found
    },
  }
}

// A control marked with data-agent-confirm stays with the visitor. The library
// would only say "refused"; its own words for this case tell the agent what to do.
export const allowAgentStep = ({ confirm, label }: Pick<AgentAction, 'confirm' | 'label'>): true => {
  if (confirm) throw new Error(`Needs a person: "${confirm}". Ask them to press "${label}" themselves.`)
  return true
}

/**
 * Where the browser offers WebMCP (document.modelContext), an agent in this tab
 * can use the page. It gets two sets of tools:
 *
 * - check_domains, compare_names and the others in utils/webmcp.ts: a whole task in one call.
 * - snapshot, act and query, from UI SDK: every control on the page, by its label.
 *
 * Both drive the page that the visitor sees. A control marked with
 * data-agent-confirm (agreeing to ask a registry, opening a registrar) stays
 * with the visitor: an agent's press fails and says who has to press it.
 */
export const useWebMcp = (session: SearchSession) => {
  const unregister: Array<() => void> = []
  let isGone = false

  onMounted(async () => {
    // data-webmcp on <html> says whether the tools registered; see llms.txt.
    unregister.push(
      registerWebMcpTools(createWebMcpHost(session), window, status => {
        document.documentElement.dataset.webmcp = status
      }),
    )

    // The bridge to the controls is a large file that only such a browser needs.
    if (!('modelContext' in document)) return
    const { createAgent, registerTools } = await import('@ui-sdk/vue/agent')
    if (!isGone) unregister.push(registerTools(createAgent(), { allow: allowAgentStep }))
  })

  onUnmounted(() => {
    isGone = true
    unregister.forEach(stop => stop())
  })
}

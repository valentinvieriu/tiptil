import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import { useNameChecks } from '~/composables/useNameChecks'
import { useNameSheet } from '~/composables/useNameSheet'
import { useNaming } from '~/composables/useNaming'
import { useRegistryLookups } from '~/composables/useRegistryLookups'
import { useResultView } from '~/composables/useResultView'
import { findNameProblem, useSearchForm } from '~/composables/useSearchForm'
import { useSearchLink } from '~/composables/useSearchLink'
import { useSettings } from '~/composables/useSettings'
import { useShortlist } from '~/composables/useShortlist'
import { MAX_AUTO_REGISTRY_LOOKUPS } from '~/config/appConfig'
import { parseDomainInput } from '~/utils/domainInput'
import { jumpTo } from '~/utils/jumpTo'
import { getResultGroup, getSilentProviders } from '~/utils/resultGroups'
import { getResultAction, getResultTone } from '~/utils/resultPresentation'
import type { UrlRequest } from '~/utils/urlState'
import type { CheckState } from '~/utils/webmcp'

const HIGHLIGHT_MS = 1800

/**
 * The page: a sheet of names, and one of them in focus. The name in focus is the
 * last one that was searched for or opened. Its results are the ones that a
 * link describes and that agents read. A link, the visitor, the AI model and an
 * agent all change the page through the same few functions.
 */
export const useSearchSession = () => {
  const settings = useSettings()
  const shortlist = useShortlist()
  const checks = useNameChecks()
  const form = useSearchForm({ canSuggest: settings.isAssistantReady })
  const sheet = useNameSheet({ checks, form })
  const { answers } = checks

  // Before a link is opened, which can bring endings of its own.
  onMounted(form.remember)

  // --- The name in focus ---

  const focus = ref('')
  // Its row shows the details.
  const isOpen = ref(false)
  const checkError = ref('')
  const wasCancelled = ref(false)

  const requested = computed(() => (focus.value ? { label: focus.value, tlds: form.orderedEndings.value } : null))
  const domains = computed(() => requested.value?.tlds.map(tld => `${focus.value}${tld}`) ?? [])
  const results = computed<DomainResult[]>(() =>
    domains.value.map(domain => answers.get(domain)).filter(result => result !== undefined),
  )
  const isChecking = computed(() => domains.value.some(checks.isWaiting))
  const total = computed(() => domains.value.length)
  const done = computed(() => domains.value.filter(domain => answers.has(domain) && !checks.isWaiting(domain)).length)
  // Endings that were stopped, or chosen after the check.
  const skipped = computed(() => (isChecking.value ? 0 : total.value - done.value))
  const silentProviders = computed(() => getSilentProviders(results.value))

  const view = useResultView(results)

  const setFocus = (label: string) => {
    if (focus.value !== label) {
      focus.value = label
      checkError.value = ''
      wasCancelled.value = false
      view.isTakenOpen.value = false
      view.clearFilters()
    }
    isOpen.value = true
  }

  // --- Showing one row ---

  const highlighted = ref('')
  let highlightTimer: ReturnType<typeof setTimeout> | undefined
  onUnmounted(() => clearTimeout(highlightTimer))

  /** Scrolls to a result, opening or clearing whatever hides it. */
  const showResult = async (domain: string) => {
    const result = results.value.find(item => item.domain === domain)
    if (!result) return

    isOpen.value = true
    if (!view.visible.value.includes(result)) view.clearFilters()
    if (getResultGroup(result) === 'taken') view.isTakenOpen.value = true
    if (!(await jumpTo(`result-${domain}`, 'center'))) return

    highlighted.value = domain
    clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => (highlighted.value = ''), HIGHLIGHT_MS)
  }

  // --- Registry lookups ---

  const lookups = useRegistryLookups({
    results: computed(() => Array.from(answers.values())),
    find: domain => answers.get(domain),
    isWaiting: checks.isWaiting,
    settings,
    verify: checks.verify,
    // The answer can move a row to the closed list of taken names. Follow it
    // there, unless the visitor went on elsewhere.
    onMoved: domain => {
      const active = document.activeElement
      const stayed = !active || active === document.body || active.closest(`[data-domain="${domain}"]`)
      if (stayed) void showResult(domain)
    },
  })
  onUnmounted(lookups.reset)

  // Free and unsure names in view whose registry can be asked, retries included.
  const askable = computed(() => ({
    free: view.lists.value.free.filter(lookups.isAskable),
    unclear: view.lists.value.unclear.filter(lookups.isAskable),
  }))

  const askAll = () => lookups.request([...askable.value.free, ...askable.value.unclear].map(result => result.domain))

  // --- Names from the AI model ---

  const naming = useNaming(sheet, async task => {
    // Loaded with the first request, so that a visitor without a model never gets this code.
    const { suggestNames } = await import('~/assistant/agent')
    if (!task.signal.aborted) await suggestNames(session, task)
  })

  // --- Checks ---

  const linkIgnored = ref<string[]>([])
  // The last link asked for a check that could not start: the name failed
  // validation, or none of its endings is one tiptil checks.
  const linkInvalid = ref(false)
  // Which free and unsure names to ask the registries about once the check
  // ends: all of them, as a link can request (the visitor may have to agree
  // first), or the first few on the sheet, when the visitor agreed before.
  const pendingVerify = ref<'all' | 'first' | null>(null)
  const stoppers = new Map<string, AbortController>()

  /** DNS only says "likely free" or "unsure". With the visitor's consent, the registry settles the first few. */
  const settleWithRegistry = () => {
    if (!settings.hasRegistryConsent.value) return
    lookups.reset()
    pendingVerify.value = 'first'
  }

  // The switch works at once, in both directions. After a yes in the question,
  // the lookups that it was about are running already.
  watch(settings.hasRegistryConsent, agreed => {
    if (!agreed) {
      pendingVerify.value = null
      lookups.reset()
    } else if (requested.value && !lookups.isBusy.value) settleWithRegistry()
  })

  /** Checks the name in focus: the endings without an answer, or all that are not certain. */
  const check = async ({ again }: { again: boolean }) => {
    const label = focus.value
    checkError.value = ''
    wasCancelled.value = false
    const stopper = new AbortController()
    stoppers.set(label, stopper)
    try {
      await checks.checkDomains(domains.value, { again, signal: stopper.signal })
    } catch (error) {
      if (focus.value === label) checkError.value = error instanceof Error ? error.message : String(error)
    } finally {
      if (stoppers.get(label) === stopper) stoppers.delete(label)
    }
  }

  const start = (label: string) => {
    linkInvalid.value = false
    shortlist.addRecent(label)
    const isOnSheet = sheet.has(label)
    sheet.addName(label)
    setFocus(label)
    lookups.reset()
    pendingVerify.value = null
    settleWithRegistry()
    if (isOnSheet) void jumpTo(`name-${label}`, 'nearest')
    return check({ again: true })
  }

  /**
   * Searches for what the field holds, or for this name. A name is checked with
   * the chosen endings. For a text with spaces, the AI model suggests names;
   * without one, its words are joined. Resolves when that is done, or at once
   * when the form shows why it cannot start.
   */
  const run = async (name?: string) => {
    linkIgnored.value = []
    if (name !== undefined) form.fill({ name })
    const request = form.submit()
    if (!request) return
    linkInvalid.value = false

    if (request.kind === 'name') return start(request.label)
    isOpen.value = false
    if (settings.isAssistantReady.value) return naming.suggest(request.text)

    const block = sheet.addBlock({ kind: 'words', text: request.text })
    await sheet.compare(
      request.labels.map(label => ({ name: label })),
      undefined,
      { block },
    )
  }

  /** Opens the row of a name on the sheet, or closes it. Opening checks the endings that have no answer. */
  const toggleName = async (label: string) => {
    if (isOpen.value && focus.value === label) {
      isOpen.value = false
      return
    }
    setFocus(label)
    settleWithRegistry()
    await check({ again: false })
  }

  /** Checks the name in focus again. Answers that are certain are reused, so this fills the gaps. */
  const rerun = async () => {
    if (requested.value && !isChecking.value) await check({ again: true })
  }

  const stop = () => {
    wasCancelled.value = true
    if (pendingVerify.value === 'first') pendingVerify.value = null
    stoppers.get(focus.value)?.abort()
  }

  // --- Links ---

  const openLink = (request: UrlRequest) => {
    linkIgnored.value = request.ignored
    pendingVerify.value = null
    if (isChecking.value) stop()

    form.fill(request)
    if (!request.run || !request.name) {
      linkInvalid.value = false
      return
    }
    // A link names one name. It does not start the joining of words, or the AI model.
    const submitted = findNameProblem(parseDomainInput(request.name).label) ? null : form.submit()
    if (submitted?.kind !== 'name') {
      linkInvalid.value = true
      return
    }

    void start(submitted.label)
    // A check starts with the result filters cleared, so the link's view is set after.
    view.clearFilters()
    view.search.value = request.search ?? ''
    view.filter.value = request.filter ?? 'all'
    view.isTakenOpen.value = request.taken ?? false
    if (request.verify) pendingVerify.value = 'all'
  }

  /** Why the last link could not start a check. */
  const linkProblem = computed(() => {
    if (!linkInvalid.value) return undefined
    const { label } = parseDomainInput(form.name.value)
    return findNameProblem(label)?.message ?? 'None of the endings given is one tiptil checks.'
  })

  watch([pendingVerify, isChecking, lookups.isSupportLoading], async ([pending, checking, loading]) => {
    if (!pending || checking || loading) return
    // Results that just arrived may still start a registry-support lookup.
    await nextTick()
    if (!pendingVerify.value || isChecking.value || lookups.isSupportLoading.value) return
    if (pendingVerify.value === 'all') void askAll()
    else {
      const first = results.value.filter(lookups.canAsk).slice(0, MAX_AUTO_REGISTRY_LOOKUPS)
      void lookups.request(first.map(result => result.domain))
    }
    pendingVerify.value = null
  })

  useSearchLink(
    computed(
      () =>
        requested.value && {
          ...requested.value,
          search: view.search.value,
          filter: view.filter.value,
          taken: view.isTakenOpen.value,
        },
    ),
    openLink,
  )

  // --- Saved names ---

  // Keep saved names in step with fresh answers (e.g. one that the registry later knows).
  watch(
    () => shortlist.saved.value.map(({ domain }) => answers.get(domain)),
    list =>
      list.forEach(
        result => result && shortlist.syncSaved(result.domain, getResultTone(result), getResultAction(result).href),
      ),
  )

  const setSaved = (domain: string, saved: boolean) => {
    if (!saved) return shortlist.removeSaved(domain)
    const result = answers.get(domain)
    if (result) shortlist.save({ domain, tone: getResultTone(result), href: getResultAction(result).href })
  }

  // --- State ---

  // Also on the page as data-check, for agents that read it. Documented in
  // public/llms.txt; keep the two in step.
  const state = computed<CheckState>(() => {
    if (linkInvalid.value) return 'invalid'
    if (isChecking.value) return 'checking'
    if (checkError.value) return 'error'
    if (lookups.pending.value) return 'awaiting-consent'
    // A batch pauses between two questions, so no row need be waiting right now.
    if (pendingVerify.value || lookups.isBusy.value) return 'verifying'
    // Other names can be verified before the first search.
    if (!requested.value) return 'idle'
    if (wasCancelled.value && skipped.value > 0) return 'cancelled'
    return 'done'
  })

  // Said once when the check ends, and once when a batch of registry lookups
  // ends; the running count is not live.
  const announcement = computed(() => {
    if (!requested.value || isChecking.value || lookups.isBatchRunning.value) return ''
    const parts = view.tally.value.map(item => `${item.count} ${item.label}`)
    const notice = lookups.notice.value
    return [`Check finished: ${parts.join(', ')}.`, notice?.title, notice?.body].filter(Boolean).join(' ')
  })

  const session = {
    form,
    sheet,
    checks,
    view,
    lookups,
    shortlist,
    settings,
    requested,
    results,
    isOpen,
    isChecking,
    total,
    done,
    skipped,
    state,
    announcement,
    checkError,
    wasCancelled,
    silentProviders,
    highlighted,
    showResult,
    askable,
    askAll,
    setSaved,
    linkIgnored,
    linkInvalid,
    linkProblem,
    run,
    rerun,
    toggleName,
    stop,
    openLink,
  }
  return { ...session, naming }
}

export type PageSession = ReturnType<typeof useSearchSession>
// What the tools for agents and the AI model work with.
export type SearchSession = Omit<PageSession, 'naming'>

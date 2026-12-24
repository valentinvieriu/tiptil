import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import { useDomainCheck } from '~/composables/useDomainCheck'
import { useRegistryLookups } from '~/composables/useRegistryLookups'
import { useResultView } from '~/composables/useResultView'
import { useSearchForm, type SearchRequest } from '~/composables/useSearchForm'
import { useSearchLink } from '~/composables/useSearchLink'
import { useShortlist } from '~/composables/useShortlist'
import { jumpTo } from '~/utils/jumpTo'
import { getResultGroup, getSilentProviders } from '~/utils/resultGroups'
import {
  compareTlds,
  getEndingCodes,
  getResultAction,
  getResultTone,
  getTldGroupKey,
  type BoardEntry,
  type BoardTone,
} from '~/utils/resultPresentation'
import type { UrlRequest } from '~/utils/urlState'
import type { CheckState } from '~/utils/webmcp'

const PLACEHOLDER_LABEL = 'yourname'
const HIGHLIGHT_MS = 1800

/**
 * One search, from the form to its results. The page shows it; a link, the
 * visitor and an agent all change it through the same few functions.
 */
export const useSearchSession = () => {
  const { checkDomains, verifyDomainWithRdap, results, progress, isChecking, cancelCheck } = useDomainCheck()
  const shortlist = useShortlist()
  const form = useSearchForm()

  // Before a link is opened, which can bring endings of its own.
  onMounted(form.remember)

  const allResults = computed<DomainResult[]>(() => [...results])
  const byDomain = computed(() => new Map(allResults.value.map(result => [result.domain, result])))
  const view = useResultView(allResults)

  const requested = ref<SearchRequest | null>(null)
  const checkError = ref('')
  const wasCancelled = ref(false)

  // --- The endings, before, during and after a check ---

  const toEntry = (label: string, tld: string, tone: BoardTone): BoardEntry => ({
    domain: `${label}${tld}`,
    tld,
    tone,
    group: getTldGroupKey(tld),
  })

  const shownLabel = computed(() => requested.value?.label ?? (form.label.value || PLACEHOLDER_LABEL))

  // One entry per ending, in curated order, so the board doesn't reshuffle as
  // answers stream in. Before a check it shows what the form holds.
  const entries = computed<BoardEntry[]>(() => {
    if (!requested.value) return form.orderedEndings.value.map(tld => toEntry(shownLabel.value, tld, 'pending'))

    const { label, tlds } = requested.value
    return [...tlds].sort(compareTlds).map(tld => {
      const result = byDomain.value.get(`${label}${tld}`)
      return toEntry(label, tld, result ? getResultTone(result) : isChecking.value ? 'pending' : 'skipped')
    })
  })

  const codes = computed(() => getEndingCodes(entries.value))
  const total = computed(() => (requested.value ? entries.value.length : 0))
  const done = computed(
    () => entries.value.filter(entry => entry.tone !== 'pending' && entry.tone !== 'skipped').length,
  )
  const skipped = computed(() => entries.value.filter(entry => entry.tone === 'skipped').length)
  const silentProviders = computed(() => getSilentProviders(allResults.value))

  // --- Showing one row ---

  const highlighted = ref('')
  let highlightTimer: ReturnType<typeof setTimeout> | undefined
  onUnmounted(() => clearTimeout(highlightTimer))

  /** Scrolls to a result, opening or clearing whatever hides it. */
  const showResult = async (domain: string) => {
    const result = byDomain.value.get(domain)
    if (!result) return

    if (!view.visible.value.includes(result)) view.clearFilters()
    if (getResultGroup(result) === 'taken') view.isTakenOpen.value = true
    if (!(await jumpTo(`result-${domain}`, 'center'))) return

    highlighted.value = domain
    clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => (highlighted.value = ''), HIGHLIGHT_MS)
  }

  // --- Registry lookups ---

  const lookups = useRegistryLookups({
    results: allResults,
    byDomain,
    isChecking,
    verify: verifyDomainWithRdap,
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

  // --- Checks ---

  const linkIgnored = ref<string[]>([])
  // The last link asked for a check that could not start: the name failed
  // validation, or none of its endings is one tiptil checks.
  const linkInvalid = ref(false)
  let running: Promise<void> = Promise.resolve()

  const check = async ({ label, tlds }: SearchRequest) => {
    checkError.value = ''
    wasCancelled.value = false
    lookups.reset()
    try {
      await checkDomains(label, tlds)
    } catch (error) {
      checkError.value = error instanceof Error ? error.message : String(error)
    }
  }

  const start = (request: SearchRequest) => {
    linkInvalid.value = false
    requested.value = request
    shortlist.addRecent(request.label)
    view.isTakenOpen.value = false
    view.clearFilters()
    running = check(request)
  }

  /**
   * Checks what the form holds, or this name with the chosen endings. Resolves
   * when the check ends, or at once when the form shows why it cannot start.
   */
  const run = async (name?: string) => {
    if (!isChecking.value) {
      linkIgnored.value = []
      if (name !== undefined) form.fill({ name })
      const request = form.submit()
      if (!request) return
      start(request)
    }
    await running
  }

  /** Checks the same search again. Answers that are certain are reused, so this fills the gaps. */
  const rerun = async () => {
    if (requested.value && !isChecking.value) running = check(requested.value)
    await running
  }

  const stop = () => {
    wasCancelled.value = true
    cancelCheck()
  }

  // --- Links ---

  // Ask the registries about free and unsure names once the linked check ends.
  // The visitor is still asked before any registry is contacted.
  const pendingLinkVerify = ref(false)

  const openLink = (request: UrlRequest) => {
    linkIgnored.value = request.ignored
    pendingLinkVerify.value = false
    if (isChecking.value) stop()

    form.fill(request)
    const submitted = request.run && request.name ? form.submit() : null
    if (!submitted) {
      linkInvalid.value = Boolean(request.name) && request.run
      return
    }

    start(submitted)
    // Starting a check clears the result filters, so the link's view is set after.
    if (request.search) view.search.value = request.search
    if (request.filter) view.filter.value = request.filter
    if (request.taken !== undefined) view.isTakenOpen.value = request.taken
    pendingLinkVerify.value = request.verify
  }

  watch([pendingLinkVerify, isChecking, lookups.isSupportLoading], async ([pending, checking, loading]) => {
    if (!pending || checking || loading) return
    // Results that just arrived may still start a registry-support lookup.
    await nextTick()
    if (!pendingLinkVerify.value || isChecking.value || lookups.isSupportLoading.value) return
    pendingLinkVerify.value = false
    void askAll()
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

  // Keep saved rows in step with fresh checks (e.g. a saved name that the
  // registry later knows).
  watch(allResults, list => {
    list.forEach(result => shortlist.syncSaved(result.domain, getResultTone(result), getResultAction(result).href))
  })

  const setSaved = (domain: string, saved: boolean) => {
    if (!saved) return shortlist.removeSaved(domain)
    const result = byDomain.value.get(domain)
    if (result) shortlist.save({ domain, tone: getResultTone(result), href: getResultAction(result).href })
  }

  // --- State ---

  // Also on the page as data-check, for agents that read it. Documented in
  // public/llms.txt; keep the two in step.
  const state = computed<CheckState>(() => {
    if (linkInvalid.value) return 'invalid'
    if (!requested.value) return 'idle'
    if (isChecking.value) return 'checking'
    if (checkError.value) return 'error'
    if (lookups.pending.value) return 'awaiting-consent'
    // A batch pauses between two questions, so no row need be waiting right now.
    if (pendingLinkVerify.value || lookups.isBusy.value) return 'verifying'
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

  return {
    form,
    view,
    lookups,
    shortlist,
    results: allResults,
    byDomain,
    requested,
    isChecking,
    state,
    announcement,
    checkError,
    errors: computed(() => progress.value.errors ?? []),
    wasCancelled,
    silentProviders,
    shownLabel,
    entries,
    codes,
    total,
    done,
    skipped,
    highlighted,
    showResult,
    askable,
    askAll,
    setSaved,
    linkIgnored,
    linkInvalid,
    run,
    rerun,
    stop,
    openLink,
  }
}

export type SearchSession = ReturnType<typeof useSearchSession>

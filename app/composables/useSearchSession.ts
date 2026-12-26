import { computed, onMounted, onUnmounted, ref, shallowReactive, watch } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import { useNameChecks, type CheckOptions } from '~/composables/useNameChecks'
import { restoreRemoved, useNameSheet } from '~/composables/useNameSheet'
import { useNaming } from '~/composables/useNaming'
import { useRegistryLookups } from '~/composables/useRegistryLookups'
import { findNameProblem, useSearchForm } from '~/composables/useSearchForm'
import { useSearchLink } from '~/composables/useSearchLink'
import { useSettings } from '~/composables/useSettings'
import { useShortlist } from '~/composables/useShortlist'
import { MAX_AUTO_REGISTRY_LOOKUPS } from '~/config/appConfig'
import { parseDomainInput } from '~/utils/domainInput'
import { jumpTo } from '~/utils/jumpTo'
import { getResultGroup, getSilentProviders, pickBest, summarizeResults } from '~/utils/resultGroups'
import { getResultTone, getUnsureCause, splitDomain } from '~/utils/resultPresentation'
import { readSheet, writeSheet } from '~/utils/sheetMemory'
import type { UrlRequest } from '~/utils/urlState'
import type { CheckState } from '~/utils/webmcp'

/**
 * The page: a sheet of names. Two things on it matter to the rest of the page.
 *
 * - The search: the name, or the list of names, that was searched for last. The
 *   address describes it, Back returns to it, and agents read its results.
 * - The open name: the row that shows its details, for one selected domain.
 *
 * A link, the visitor, the AI model and an agent all change the page through the
 * same few functions.
 */
export const useSearchSession = () => {
  const settings = useSettings()
  const shortlist = useShortlist()
  const checks = useNameChecks()
  const form = useSearchForm({ canSuggest: settings.isAssistantReady })
  const sheet = useNameSheet({ checks, form })
  const { answers } = checks

  const answersOf = (domains: string[]): DomainResult[] =>
    domains.map(domain => answers.get(domain)).filter(result => result !== undefined)
  const domainsOf = (label: string) => form.orderedEndings.value.map(tld => `${label}${tld}`)

  // --- The search ---

  const searched = ref<string[]>([])
  // Counts the searches, so that each becomes a step for the Back button.
  const searchId = ref(0)

  const domains = computed(() => searched.value.flatMap(label => form.searchEndings.value.map(tld => label + tld)))
  const results = computed(() => answersOf(domains.value))
  // A staged list is still running between its first and second batches.
  const checkingList = ref<number>()
  const isChecking = computed(() => checkingList.value === searchId.value || domains.value.some(checks.isWaiting))
  const done = computed(() => results.value.length)
  const total = computed(() => domains.value.length)
  const unchecked = computed(() => domains.value.filter(domain => checks.getTone(domain) === 'skipped').length)

  // --- The open name ---

  const openName = ref('')
  // The domain whose details show. Empty until there is an answer to pick.
  const selected = ref('')
  // The visitor chose it, or the check was over when the page chose it, so it stays.
  let isSettled = false

  const openDomains = computed(() => (openName.value ? domainsOf(openName.value) : []))
  const openResults = computed(() => answersOf(openDomains.value))
  const isOpenChecking = computed(() => openDomains.value.some(checks.isWaiting))
  // Endings that were stopped, or chosen after the check.
  const skipped = computed(() =>
    isOpenChecking.value
      ? 0
      : openDomains.value.length - openDomains.value.filter(domain => answers.has(domain)).length,
  )
  const silentProviders = computed(() => getSilentProviders(openResults.value))

  const select = (domain: string) => {
    selected.value = domain
    isSettled = domain !== ''
  }

  const open = (label: string, domain = '') => {
    if (domain || openName.value !== label) select(domain)
    openName.value = label
  }
  const close = () => open('')

  /** Selects the most useful domain of the open name, unless the visitor selected one. */
  const settleSelection = () => {
    if (isSettled && openDomains.value.includes(selected.value)) return
    selected.value = pickBest(openResults.value)?.domain ?? ''
    isSettled = selected.value !== '' && !isOpenChecking.value
  }

  // --- Registry lookups ---

  const lookups = useRegistryLookups({
    find: domain => answers.get(domain),
    isWaiting: checks.isWaiting,
    settings,
    verify: checks.verify,
  })
  onUnmounted(lookups.reset)

  // Free and unsure domains of the open name whose registry can be asked, retries
  // included. When a DNS service was silent, another try at DNS comes first: asking
  // many registries would show them names that DNS can still find an owner for.
  const askable = computed(() => {
    const all = openResults.value.filter(lookups.canAsk)
    return {
      free: all.filter(result => getResultGroup(result) === 'free'),
      unclear: all.filter(result => getResultGroup(result) === 'unclear' && getUnsureCause(result) !== 'no-answer'),
    }
  })

  const askAll = () => lookups.request([...askable.value.free, ...askable.value.unclear].map(result => result.domain))

  // Which free and unsure domains of the open name to ask the registries about
  // once the check ends: all of them, as a link can request (the visitor may have
  // to agree first), or the first few, when the visitor agreed before.
  const pendingVerify = ref<'all' | 'first' | null>(null)

  /** DNS only says "likely free" or "unsure". With the visitor's consent, the registry settles the first few. */
  const settleWithRegistry = () => {
    lookups.reset()
    pendingVerify.value = settings.hasRegistryConsent.value ? 'first' : null
  }

  // The switch works at once, in both directions. After a yes in the question,
  // the lookups that it was about are running already.
  watch(settings.hasRegistryConsent, agreed => {
    if (!agreed || (openName.value && !lookups.isBusy.value)) settleWithRegistry()
  })

  watch([pendingVerify, isOpenChecking], ([pending, checking]) => {
    if (!pending || checking) return
    pendingVerify.value = null
    if (pending === 'all') return void askAll()
    const first = openResults.value.filter(lookups.canAsk).slice(0, MAX_AUTO_REGISTRY_LOOKUPS)
    void lookups.request(first.map(result => result.domain))
  })

  // --- Names from the AI model ---

  const naming = useNaming(sheet, async task => {
    // Loaded with the first request, so that a visitor without a model never gets this code.
    const { suggestNames } = await import('~/assistant/agent')
    if (!task.signal.aborted) await suggestNames(session, task)
  })

  watch(settings.isAssistantReady, enabled => {
    if (!enabled) naming.stop()
  })

  // --- Checks ---

  const checkError = ref('')
  const wasCancelled = ref(false)
  const running = shallowReactive(new Set<AbortController>())

  /** Runs a check that "stop" can end, and keeps the reason when it fails. */
  const track = async (check: (options: CheckOptions) => Promise<unknown>) => {
    checkError.value = ''
    wasCancelled.value = false
    const id = searchId.value
    const stopper = new AbortController()
    running.add(stopper)
    try {
      await check({ signal: stopper.signal })
    } catch (error) {
      if (!stopper.signal.aborted && searchId.value === id) {
        checkError.value = error instanceof Error ? error.message : String(error)
      }
    } finally {
      running.delete(stopper)
    }
  }

  const checkOpenName = (again?: CheckOptions['again']) =>
    track(options => checks.checkDomains(openDomains.value, { ...options, again }))

  const stop = () => {
    wasCancelled.value = true
    pendingVerify.value = null
    running.forEach(stopper => stopper.abort())
  }

  const linkIgnored = ref<string[]>([])
  // The last link asked for a check that could not start: the name failed
  // validation, or none of its endings is one tiptil checks.
  const linkInvalid = ref(false)

  let submittedText = ''
  const followSearch = (name: string) => {
    form.fill({ name })
    submittedText = name
  }
  const beginSearch = (labels: string[]) => {
    submittedText = form.name.value
    wasCancelled.value = false
    checkError.value = ''
    form.useAllEndings()
    linkInvalid.value = false
    searched.value = labels
    searchId.value++
  }

  /** Searches for one name: a row on top, open, with every ending checked. */
  const searchName = (label: string, again: CheckOptions['again'] = 'stale', domain = '') => {
    const isOnSheet = sheet.has(label)
    beginSearch([label])
    shortlist.addRecent(label)
    sheet.addSearched([label])
    select(domain)
    openName.value = label
    settleWithRegistry()
    if (isOnSheet) void jumpTo(`name-${label}`, 'nearest')
    return checkOpenName(again)
  }

  /** Searches for several names: a row for each, side by side. */
  const searchList = (labels: string[], again?: CheckOptions['again']) => {
    beginSearch(labels)
    sheet.addSearched(labels)
    close()
    settleWithRegistry()
    return checkList(labels, again)
  }

  const checkList = async (labels: string[], again?: CheckOptions['again']) => {
    const id = searchId.value
    checkingList.value = id
    await track(options => sheet.checkListed(labels, { ...options, again }))
    if (checkingList.value === id) checkingList.value = undefined
  }

  // The sheet shows an answer for each of these names.
  const isAnswered = (labels: string[]): boolean =>
    labels.length > 0 && labels.every(label => sheet.has(label) && answersOf(domainsOf(label)).length > 0)

  /**
   * Searches for what the field holds, or for this name. A name is checked with
   * the chosen endings. For a text with spaces, the AI model suggests names;
   * without one, its words are joined. Resolves when that is done, or at once
   * when the form shows why it cannot start.
   */
  const run = async (name?: string) => {
    linkIgnored.value = []
    if (name !== undefined) form.fill({ name })
    // Whoever asks twice wants a new answer, not the one from a minute ago.
    const again = isAnswered(form.labels.value) ? 'all' : 'stale'
    const request = form.submit()
    if (!request) return

    if (request.kind === 'name') return searchName(request.label, again, request.domain)
    if (request.kind === 'list') return searchList(request.labels, again)
    close()
    if (settings.isAssistantReady.value) {
      // The names are the model's, and they change. The sheet keeps them, the address does not.
      beginSearch([])
      return naming.suggest(request.text)
    }

    beginSearch(request.labels)
    const block = sheet.addBlock({ kind: 'words', text: request.text })
    sheet.addNames(
      block,
      request.labels.map(label => ({ label, group: '', why: '' })),
    )
    await checkList(request.labels, again)
  }

  /** Opens the row of a name, for this domain or the best one, and checks the endings that have no answer. */
  const showName = async (label: string, domain = '') => {
    // The field follows, unless the visitor is writing something else.
    if (!form.name.value.trim() || (form.name.value === submittedText && form.label.value)) followSearch(label)
    // With a list, the address keeps the list.
    if (searched.value.length < 2) {
      if (!searched.value.includes(label)) form.useAllEndings()
      searched.value = [label]
    }
    open(label, domain)
    settleWithRegistry()
    await checkOpenName()
  }

  const toggleName = async (label: string) => {
    if (openName.value === label) close()
    else await showName(label)
  }

  /** Shows the details of a domain on the sheet, in the row of its name. */
  const showDomain = async (domain: string) => {
    const { label } = splitDomain(domain)
    if (openName.value === label) select(domain)
    else await showName(label, domain)
  }

  /** Puts a saved domain back on the sheet, and opens it. */
  const showSaved = async (domain: string) => {
    const { label, tld } = splitDomain(domain)
    form.addEndings([tld])
    sheet.addSearched([label])
    await showName(label, domain)
    void jumpTo(`name-${label}`, 'nearest')
  }

  /** Checks the open name again. Answers that are certain are reused, so this fills the gaps. */
  const rerun = async () => {
    if (openName.value && !isOpenChecking.value) await checkOpenName('stale')
  }

  /** Finish a whole search without sending the domains that already have answers. */
  const finishSearch = () => track(options => checks.checkDomains(domains.value, options))

  /** Asks DNS about one domain again, for one that got no answer. */
  const checkOne = (domain: string) => track(options => checks.checkDomains([domain], { ...options, again: 'stale' }))

  // --- Taking names away. Each returns the way back. ---

  /** Nothing may go on about a name that is gone. */
  const forgetRemoved = () => {
    const running = naming.running.value
    if (running && !sheet.blocks.value.some(({ id }) => id === running.id)) naming.stop()
    searched.value = searched.value.filter(sheet.has)
    if (openName.value && !sheet.has(openName.value)) close()
  }

  // Undo restores the field and the open domain unless the visitor has moved on.
  const rememberSearch = () => {
    const before = {
      names: searched.value,
      input: form.name.value,
      submittedText,
      open: openName.value,
      domain: selected.value,
    }
    return (undo: () => void) => {
      const after = {
        id: searchId.value,
        names: searched.value,
        input: form.name.value,
        open: openName.value,
        domain: selected.value,
      }
      return () => {
        undo()
        if (searchId.value !== after.id || openName.value !== after.open || selected.value !== after.domain) return
        const restored = restoreRemoved(before.names, after.names, searched.value).filter(sheet.has)
        const complete = restored.join() === before.names.join()
        const follow = form.name.value === after.input || form.name.value === submittedText
        searched.value = restored
        submittedText = complete ? before.submittedText : restored.join(', ')
        if (follow) form.fill({ name: complete ? before.input : submittedText })
        if (sheet.has(before.open)) open(before.open, before.domain)
      }
    }
  }

  const removeName = (label: string): (() => void) => {
    const restore = rememberSearch()
    const before = searched.value
    const undo = sheet.removeName(label)
    forgetRemoved()
    if (
      before.length !== searched.value.length &&
      form.name.value === submittedText &&
      (!form.isPhrase.value || form.labels.value.includes(label))
    ) {
      followSearch(searched.value.join(', '))
    }
    return restore(undo)
  }

  const startOver = (): (() => void) => {
    const restore = rememberSearch()
    naming.stop()
    running.forEach(stopper => stopper.abort())
    const undo = sheet.clear()
    close()
    form.fill({ name: '' })
    beginSearch([])
    linkIgnored.value = []
    return restore(undo)
  }

  // --- The sheet lasts as long as the tab ---

  const remember = () => {
    const names = sheet.labels.value
    writeSheet({
      blocks: sheet.blocks.value,
      endings: form.endings.value,
      answers: answersOf(names.flatMap(domainsOf)),
    })
  }

  const rememberWhenHidden = () => {
    if (document.visibilityState === 'hidden') remember()
  }

  onMounted(() => {
    form.remember()
    const before = readSheet()
    if (before) {
      form.fill({ tlds: before.endings })
      checks.restore(before.answers)
      sheet.restore(before.blocks)
    }
    // Writing on the way out is enough. A phone can end a hidden page without a word.
    window.addEventListener('pagehide', remember)
    document.addEventListener('visibilitychange', rememberWhenHidden)
  })
  onUnmounted(() => {
    window.removeEventListener('pagehide', remember)
    document.removeEventListener('visibilitychange', rememberWhenHidden)
  })

  // --- Links ---

  const openLink = (request: UrlRequest) => {
    linkIgnored.value = request.ignored
    pendingVerify.value = null

    form.fill(request)
    if (!request.run || !request.name) {
      linkInvalid.value = false
      return
    }
    // A link holds names. It does not start the joining of words, or the AI model.
    const submitted = form.isPhrase.value ? null : form.submit()
    if (submitted?.kind === 'name') {
      void searchName(submitted.label, 'stale', submitted.domain)
      if (request.verify) pendingVerify.value = 'all'
    } else if (submitted?.kind === 'list') void searchList(submitted.labels)
    else linkInvalid.value = true
  }

  /** Why the last link could not start a check. */
  const linkProblem = computed(() => {
    if (!linkInvalid.value) return undefined
    const problem = form.isPhrase.value ? findNameProblem(parseDomainInput(form.name.value).label) : form.problem.value
    return problem?.message ?? 'None of the endings given is one tiptil checks.'
  })

  // Reads the address once mounted, after the sheet of this tab is back.
  useSearchLink(
    computed(() =>
      searched.value.length > 0
        ? { names: searched.value, tlds: form.searchEndings.value, search: searchId.value }
        : null,
    ),
    openLink,
    linkInvalid,
  )

  // --- Saved names ---

  // Keep saved names in step with fresh answers (e.g. one that the registry later knows).
  watch(
    () => answersOf(shortlist.saved.value.map(({ domain }) => domain)),
    list => list.forEach(result => shortlist.syncSaved(result.domain, getResultTone(result), result.checkedAt ?? 0)),
  )

  const setSaved = (domain: string, saved: boolean) => {
    if (!saved) return shortlist.removeSaved(domain)
    const result = answers.get(domain)
    if (result) shortlist.save({ domain, tone: getResultTone(result), checkedAt: result.checkedAt ?? Date.now() })
  }

  /** Asks DNS about every saved domain again. */
  const checkSaved = () => {
    const saved = shortlist.saved.value.map(({ domain }) => domain)
    return track(options => checks.checkDomains(saved, { ...options, again: 'all' }))
  }

  // --- State ---

  // Also on the page as data-check, for agents that read it. Documented in
  // public/llms.txt; keep the two in step.
  const state = computed<CheckState>(() => {
    if (linkInvalid.value) return 'invalid'
    if (isChecking.value) return 'checking'
    if (checkError.value) return 'error'
    if (lookups.pending.value) return 'awaiting-consent'
    // A batch pauses between two questions, so no domain need be waiting right now.
    if (pendingVerify.value || lookups.isBusy.value) return 'verifying'
    if (searched.value.length === 0 || !total.value) return 'idle'
    if (wasCancelled.value && unchecked.value) return 'cancelled'
    return unchecked.value ? 'partial' : 'done'
  })

  // Said once when the check ends, and once when a batch of registry lookups
  // ends; the running count is not live.
  const announcement = computed(() => {
    if (!total.value || isChecking.value || lookups.isBatchRunning.value || linkInvalid.value) return ''
    const status = checkError.value
      ? 'Check failed.'
      : state.value === 'cancelled'
        ? 'Check stopped.'
        : unchecked.value
          ? 'Check incomplete.'
          : 'Check finished.'
    const names = searched.value.length > 1 ? `${searched.value.length} names: ` : ''
    const notice = lookups.notice.value
    return [`${status} ${names}${summarizeResults(results.value, unchecked.value)}.`, notice?.title, notice?.body]
      .filter(Boolean)
      .join(' ')
  })

  const session = {
    form,
    sheet,
    checks,
    lookups,
    shortlist,
    settings,
    searched,
    searchId,
    results,
    isChecking,
    total,
    done,
    unchecked,
    finishSearch,
    openName,
    selected,
    openResults,
    isOpenChecking,
    skipped,
    silentProviders,
    settleSelection,
    state,
    announcement,
    checkError,
    wasCancelled,
    askable,
    askAll,
    setSaved,
    checkSaved,
    linkIgnored,
    linkInvalid,
    linkProblem,
    isAnswered,
    run,
    rerun,
    checkOne,
    toggleName,
    showDomain,
    showSaved,
    removeName,
    startOver,
    stop,
    openLink,
  }
  return { ...session, naming }
}

export type PageSession = ReturnType<typeof useSearchSession>
// What the tools for agents and the AI model work with.
export type SearchSession = Omit<PageSession, 'naming'>

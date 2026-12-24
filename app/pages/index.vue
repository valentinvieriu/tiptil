<template>
  <div class="page">
    <header class="masthead">
      <a href="/" class="brand" aria-label="tiptil, home">
        <TiptilMark class="brand-mark" />
      </a>
      <p class="masthead-title tt-display">Domain checker</p>
      <p class="masthead-tag tt-caps">Free, with no account<br />and no tracking.</p>
      <nav class="topnav" aria-label="Page">
        <a href="#how-it-works" class="topnav-link" @click.prevent="jumpTo('how-it-works')">How it works</a>
        <button
          type="button"
          class="topnav-link theme-toggle"
          :title="isNight ? 'Use the light theme' : 'Use the dark theme'"
          @click="toggleTheme"
        >
          <span class="theme-glyph" aria-hidden="true"></span>
          {{ isNight ? 'Light theme' : 'Dark theme' }}
        </button>
        <a href="#saved" class="topnav-link" @click.prevent="jumpTo('saved')">
          Saved<span v-if="saved.length" class="topnav-count">{{ saved.length }}</span>
        </a>
      </nav>
    </header>

    <main class="spread">
      <section class="index-col" aria-labelledby="page-title">
        <h1 id="page-title" class="tt-display">Is your name still free?</h1>
        <p class="lede">
          Type a name, and tiptil checks it with each ending that you choose, such as .com or .io. The checks run in
          your browser, so registrars (the companies that sell domains) do not see your search.
        </p>
        <p v-if="linkIgnored.length" class="notice link-notice" role="status">
          This link asked for {{ joinNames(linkIgnored) }}. tiptil does not check
          {{ linkIgnored.length === 1 ? 'it' : 'them' }}, so
          {{ linkIgnored.length === 1 ? 'it was' : 'they were' }} left out.
        </p>
        <DomainForm
          ref="formRef"
          :checking="isChecking"
          :recent="recent"
          @submit="handleSubmit"
          @cancel="handleCancel"
          @clear-recent="clearRecent"
          @draft="draft = $event"
        />
      </section>

      <section class="catalog-col" aria-labelledby="catalog-title" :data-check="checkState">
        <header class="catalog-head">
          <h2 id="catalog-title" class="catalog-title">
            <span class="tt-display">Endings</span>
            <span class="catalog-for">for <span class="mono catalog-label">{{ shownLabel }}</span></span>
          </h2>
          <p v-if="!requested" class="summary">
            {{ previewEntries.length }} {{ previewEntries.length === 1 ? 'ending' : 'endings' }} selected
          </p>
        </header>

        <!-- Pinned at every width once a search exists. During a check it counts
             up; afterwards the tally buttons jump to each group. They are buttons,
             not #links, because the URL fragment holds the search. -->
        <div v-if="requested" class="progress-strip">
          <template v-if="isChecking">
            <span class="strip-steps" aria-hidden="true">
              <i v-for="step in stripSteps" :key="step.index" :class="{ on: step.on, latest: step.latest }"></i>
            </span>
            <span class="strip-text">
              Checking {{ progressDone }} of {{ progressTotal
              }}<template v-if="counts.free"> · {{ counts.free }} free so far</template>
            </span>
          </template>
          <template v-else>
            <span v-if="filtersActive" class="strip-filtered">filtered</span>
            <template v-for="item in tally" :key="item.key">
              <button
                v-if="item.count > 0"
                type="button"
                class="tally"
                :class="item.key"
                @click="jumpTo(`group-${item.key}`)"
              >
                <b>{{ item.count }}</b> {{ item.label }}
              </button>
              <span v-else class="tally idle" :class="item.key"><b>{{ item.count }}</b> {{ item.label }}</span>
            </template>
            <button v-if="filtersActive" type="button" class="tt-link strip-clear" @click="clearResultFilters">
              clear filter
            </button>
          </template>
        </div>
        <p class="visually-hidden" role="status">{{ finalAnnouncement }}</p>

        <template v-if="requested">
          <div v-if="checkError" class="notice danger" role="alert">
            <p><strong>The check stopped with an error.</strong> {{ checkError }}</p>
            <button type="button" class="tt-link" @click="rerunRequested">try again</button>
          </div>

          <div v-else-if="wasCancelled && skippedCount > 0" class="notice">
            <p>
              <strong>You stopped the check.</strong> tiptil did not check {{ skippedCount }}
              {{ skippedCount === 1 ? 'domain' : 'domains' }}.
            </p>
            <button type="button" class="tt-link" @click="rerunRequested">check the rest</button>
          </div>

          <div v-if="failedProviders.length" class="notice warn">
            <p>
              <strong>{{ joinNames(failedProviders) }} did not answer for many domains.</strong>
              For this reason, more domains can show as unsure.
            </p>
          </div>

          <details v-if="progress.errors && progress.errors.length" class="notice warn">
            <summary>
              {{ progress.errors.length }} {{ progress.errors.length === 1 ? 'error' : 'errors' }} during the check
            </summary>
            <ul>
              <li v-for="(error, index) in progress.errors" :key="index">{{ error }}</li>
            </ul>
          </details>
        </template>

        <TldBoard :entries="catalogEntries" :idle="!requested" class="catalog-board" @select="focusDomain" />

        <div v-if="requested" class="results">
          <div v-if="showToolbar" class="toolbar">
            <label class="toolbar-filter">
              <span class="visually-hidden">Filter results by ending</span>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5L14 14" />
              </svg>
              <input
                v-model="resultSearch"
                type="search"
                class="mono"
                placeholder="Filter, for example .de"
                autocomplete="off"
                spellcheck="false"
              />
            </label>
            <div v-if="tldFilterOptions.length > 2" class="segmented" role="group" aria-label="Filter by group">
              <button
                v-for="option in tldFilterOptions"
                :key="option.value"
                type="button"
                :aria-pressed="tldFilter === option.value"
                @click="tldFilter = option.value"
              >
                {{ option.label }} <span>{{ option.count }}</span>
              </button>
            </div>
            <button v-if="filtersActive" type="button" class="tt-link" @click="clearResultFilters">clear filter</button>
          </div>

          <p v-if="filtersActive && filteredResultsCount === 0" class="empty-filter">
            No results match this filter.
            <button type="button" class="tt-link" @click="clearResultFilters">show all results</button>
          </p>

          <!-- Free -->
          <section v-if="lists.free.length" class="group free" aria-labelledby="group-free">
            <header class="group-head">
              <h3 id="group-free" class="group-title tt-display">
                <span class="circled">free<CatalogMark tone="free" :variant="2" still class="title-loop" /></span>
              </h3>
              <span class="count">{{ lists.free.length }}</span>
              <span class="group-note">{{ freeNote }}</span>
              <button
                v-if="batchGroup === 'free'"
                type="button"
                class="tt-link group-action"
                :disabled="isChecking || isRdapBatchChecking"
                @click="handleVerifyAllRdap"
              >
                <span v-if="isRdapBatchChecking" class="tt-spinner" aria-hidden="true"></span>
                {{ rdapGroupActionLabel }}
              </button>
            </header>

            <RegistryConsent
              v-if="pendingRdapIntent?.type === 'batch'"
              v-bind="pendingBatchCounts"
              @confirm="confirmRdapPrivacy"
              @cancel="cancelRdapPrivacy"
            />

            <div v-if="registryNotice" class="notice warn registry-notice">
              <p><strong>{{ registryNotice.title }}</strong> {{ registryNotice.body }}</p>
            </div>

            <div class="rows">
              <template v-for="result in lists.free" :key="result.domain">
                <DomainResult
                  v-bind="rowProps(result)"
                  can-save
                  @verify-rdap="handleVerifyRdap"
                  @toggle-save="handleToggleSave"
                />
                <RegistryConsent
                  v-if="isRdapPrivacyPromptFor(result.domain)"
                  :single="result.domain"
                  @confirm="confirmRdapPrivacy"
                  @cancel="cancelRdapPrivacy"
                />
              </template>
            </div>
          </section>

          <section v-else-if="!isChecking && !filtersActive && totalResults > 0" class="none-free">
            <p class="none-free-title tt-display">Nothing looks free for “{{ requested.label }}” with these endings.</p>
            <p class="none-free-body">Try one of these names, or choose more endings.</p>
            <div class="variations">
              <button
                v-for="variation in variations"
                :key="variation"
                type="button"
                class="variation mono"
                @click="formRef?.runLabel(variation)"
              >
                {{ variation }}
              </button>
            </div>
          </section>

          <!-- Unsure: split by cause, since each cause has a different next step. -->
          <section v-if="lists.unclear.length" class="group unsure" aria-labelledby="group-unclear">
            <header class="group-head">
              <h3 id="group-unclear" class="group-title tt-display">unsure</h3>
              <span class="count">{{ lists.unclear.length }}</span>
              <button
                v-if="batchGroup === 'unclear'"
                type="button"
                class="tt-link group-action"
                :disabled="isChecking || isRdapBatchChecking"
                @click="handleVerifyAllRdap"
              >
                <span v-if="isRdapBatchChecking" class="tt-spinner" aria-hidden="true"></span>
                {{ rdapGroupActionLabel }}
              </button>
            </header>

            <RegistryConsent
              v-if="pendingRdapIntent?.type === 'batch' && !lists.free.length"
              v-bind="pendingBatchCounts"
              @confirm="confirmRdapPrivacy"
              @cancel="cancelRdapPrivacy"
            />

            <div v-if="registryNotice && !lists.free.length" class="notice warn registry-notice">
              <p><strong>{{ registryNotice.title }}</strong> {{ registryNotice.body }}</p>
            </div>

            <div v-for="part in unsureParts" :key="part.cause" class="subgroup">
              <div class="subhead">
                <h4 class="subhead-title">{{ part.title }}</h4>
                <span class="subhead-count">{{ part.results.length }}</span>
                <p class="subhead-note">{{ part.note }}</p>
                <button
                  v-if="part.cause === 'no-answer'"
                  type="button"
                  class="tt-link"
                  :disabled="isChecking"
                  @click="rerunRequested"
                >
                  check these again
                </button>
              </div>
              <div class="rows">
                <template v-for="result in part.results" :key="result.domain">
                  <DomainResult
                    v-bind="rowProps(result)"
                    can-save
                    @verify-rdap="handleVerifyRdap"
                    @toggle-save="handleToggleSave"
                  />
                  <RegistryConsent
                    v-if="isRdapPrivacyPromptFor(result.domain)"
                    :single="result.domain"
                    @confirm="confirmRdapPrivacy"
                    @cancel="cancelRdapPrivacy"
                  />
                </template>
              </div>
            </div>
          </section>

          <!-- Taken -->
          <section v-if="lists.taken.length" class="group taken" aria-labelledby="group-taken">
            <header class="group-head">
              <h3 id="group-taken" class="group-title tt-display">taken</h3>
              <span class="count">{{ lists.taken.length }}</span>
              <span class="group-note">{{ takenNote }}</span>
              <button
                type="button"
                class="tt-link group-action"
                :aria-expanded="showTaken"
                :aria-controls="showTaken ? 'taken-rows' : undefined"
                @click="showTaken = !showTaken"
              >
                {{ showTaken ? 'hide' : 'show all' }}
              </button>
            </header>

            <button
              v-if="!showTaken"
              type="button"
              class="taken-peek"
              :aria-expanded="false"
              :aria-label="`Show all ${lists.taken.length} taken domains`"
              @click="showTaken = true"
            >
              <template v-for="part in takenParts" :key="part.tone">
                <span v-if="part.tone !== 'taken' || takenParts.length > 1" class="peek-label" aria-hidden="true">{{
                  TONE_LABELS[part.tone]
                }}</span>
                <span
                  v-for="result in part.results"
                  :key="result.domain"
                  class="mono"
                  :class="part.tone"
                  aria-hidden="true"
                  >{{ splitDomain(result.domain).tld }}</span
                >
              </template>
            </button>

            <div v-else id="taken-rows">
              <div v-for="part in takenParts" :key="part.tone" class="subgroup">
                <div v-if="part.tone !== 'taken' || takenParts.length > 1" class="subhead">
                  <h4 class="subhead-title">{{ TONE_LABELS[part.tone] }}</h4>
                  <span class="subhead-count">{{ part.results.length }}</span>
                  <p v-if="TAKEN_NOTES[part.tone]" class="subhead-note">{{ TAKEN_NOTES[part.tone] }}</p>
                </div>
                <div class="rows">
                  <DomainResult
                    v-for="result in part.results"
                    :key="result.domain"
                    v-bind="rowProps(result)"
                    :compact="part.tone !== 'expiring' && part.tone !== 'forsale'"
                    :can-save="part.tone !== 'taken' && part.tone !== 'reserved'"
                    @toggle-save="handleToggleSave"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>

      <!-- The right rail: progress, then the names you starred, kept in view
           together so a new star lands where you can see it. -->
      <div class="map-col">
        <div class="rail">
          <ProgressMap
            class="rail-progress"
            :entries="catalogEntries"
            :done="progressDone"
            :total="progressTotal"
            :checking="isChecking"
            :idle="!requested"
          />
          <SavedList class="rail-saved" :items="saved" @remove="removeSaved" @clear="clearSaved" />
        </div>
      </div>

      <aside class="side-col">
        <section id="how-it-works" class="how tt-panel" aria-labelledby="how-title">
          <h2 id="how-title" class="how-title tt-caps">How it works</h2>
          <ol>
            <li>
              <span class="how-n" aria-hidden="true">1</span>
              <div>
                <strong>Your browser asks DNS directly.</strong>
                DNS is the address book of the internet. Your browser asks {{ firstProvider }} if each domain is in it.
                Your search does not go through tiptil.
              </div>
            </li>
            <li>
              <span class="how-n" aria-hidden="true">2</span>
              <div>
                <strong>No record usually means free.</strong>
                If {{ firstProvider }} has no record of a domain, or no clear answer, your browser asks
                {{ secondProvider }} too. If both have no record, tiptil says “likely free”. DNS cannot prove it: some
                registered domains are not in DNS.
              </div>
            </li>
            <li>
              <span class="how-n" aria-hidden="true">3</span>
              <div>
                <strong>You decide when to ask the registry.</strong>
                A registry is the company that runs an ending, such as .com. Its lookup (RDAP) gives a more certain
                answer. But your browser then sends the domain to the registry, so tiptil asks you first.
              </div>
            </li>
          </ol>
        </section>
      </aside>
    </main>

    <footer class="imprint">
      <TiptilMark class="imprint-mark" />
      <p>
        The checks go from your browser to {{ firstProvider }} and {{ secondProvider }} DNS, not through tiptil. These
        services ask the DNS servers of the registry, so a registry can see the domain, but not who asked. It sees you
        only if you agree to ask it. A registrar sees a domain only when you open its link.
      </p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useDomainCheck, CheckStage } from '~/composables/useDomainCheck'
import { useShortlist } from '~/composables/useShortlist'
import {
  canRequestRdapVerification,
  getRdapRootTld,
  getRdapSupportForRootTlds,
  isTransientRdapFailure,
  type DomainResult,
  type RdapSupport,
} from '~/composables/domain'
import { ACTIVE_DOH_PROVIDER_KEYS, PROVIDERS } from '~/config/appConfig'
import {
  TONE_LABELS,
  compareTlds,
  getDomainTld,
  getEndingCodes,
  getResultAction,
  getResultTone,
  getTldGroupKey,
  describeRegistryStop,
  hasNoLookup,
  joinNames,
  splitDomain,
  type BoardEntry,
  type BoardTone,
  type RdapSupportState,
  type TldGroupKey,
} from '~/utils/resultPresentation'
import {
  getResultGroup,
  getSilentProviders,
  groupResults,
  splitTaken,
  splitUnsureByCause,
  type ResultGroupKey,
  type TakenTone,
} from '~/utils/resultGroups'
import { createRegistryQueue, type AskOutcome } from '~/utils/registryQueue'
import { popularTLDs } from '~/utils/tlds'
import type DomainForm from '~/components/DomainForm.vue'
import {
  URL_PARAM_KEYS,
  buildUrlHash,
  isStateHash,
  parseUrlRequest,
  readUrlParams,
  type UrlRequest,
} from '~/utils/urlState'
import { registerWebMcpTools, type CheckState, type WebMcpHost } from '~/utils/webmcp'

const { checkDomains, verifyDomainWithRdap, results, progress, isChecking, cancelCheck } = useDomainCheck()
const { saved, recent, isSaved, toggleSaved, removeSaved, clearSaved, syncSaved, addRecent, clearRecent } =
  useShortlist()
const wasCancelled = ref(false)
type TldFilter = 'all' | TldGroupKey
type RdapIntent = { type: 'single' | 'batch'; domains: string[] }

const formRef = ref<InstanceType<typeof DomainForm> | null>(null)
const requested = ref<{ label: string; tlds: string[] } | null>(null)
const checkError = ref('')
const resultSearch = ref('')
const tldFilter = ref<TldFilter>('all')
const showTaken = ref(false)
const highlightedDomain = ref('')
let highlightTimer: ReturnType<typeof setTimeout> | undefined
const rdapPendingDomains = ref<Set<string>>(new Set())
const rdapPrivacyAcknowledged = ref(false)
const pendingRdapIntent = ref<RdapIntent | null>(null)
// More than one batch can run: an agent can ask while the visitor's runs.
const rdapBatchCount = ref(0)
const isRdapBatchChecking = computed(() => rdapBatchCount.value > 0)
// Set when a registry server failed before the last batch was through with it.
const registryStop = ref<{ servers: number; notAsked: string[] }>({ servers: 0, notAsked: [] })
const rdapSupportByRootTld = ref<Record<string, RdapSupport>>({})
const rdapSupportLoading = ref(false)
let rdapSupportRequestId = 0
const RDAP_PRIVACY_ACK_KEY = 'tiptil:rdap-privacy-acknowledged'
const TOOLBAR_THRESHOLD = 24

// The first service answers for most taken names alone; the second is asked
// about names that look free or odd.
const [firstProvider, secondProvider] = ACTIVE_DOH_PROVIDER_KEYS.map(key => PROVIDERS[key].name)

const THEME_KEY = 'tiptil:theme'
const PLACEHOLDER_LABEL = 'yourname'
const isNight = ref(false)

// The day edition follows the system unless a choice is remembered per
// device. The head script in nuxt.config applies it before paint; this keeps
// the toggle in sync.
const toggleTheme = () => {
  isNight.value = !isNight.value
  document.documentElement.classList.toggle('night', isNight.value)
  try {
    localStorage.setItem(THEME_KEY, isNight.value ? 'night' : 'light')
  } catch {
    // The choice just won't persist.
  }
}

// What the form holds right now, so the catalog is printed before a check. It
// starts with the form's own default: the form reports its state while it is
// set up, which the server renders in time for the catalog but the browser
// does not, so an empty start made the two disagree (a hydration mismatch).
const draft = ref<{ label: string; tlds: string[] }>({ label: '', tlds: [...popularTLDs] })

onMounted(() => {
  isNight.value = document.documentElement.classList.contains('night')
  try {
    rdapPrivacyAcknowledged.value = localStorage.getItem(RDAP_PRIVACY_ACK_KEY) === '1'
  } catch {
    rdapPrivacyAcknowledged.value = false
  }
})

onUnmounted(() => {
  clearTimeout(highlightTimer)
  searchEnd.abort()
})

watch(
  () => progress.value.stage,
  newStage => {
    if (newStage === CheckStage.CANCELLED) {
      wasCancelled.value = true
    }
  },
)

watch(
  () => isChecking.value,
  newValue => {
    if (newValue === true) {
      wasCancelled.value = false
    }
  },
)

const allResults = computed<DomainResult[]>(() => [...results])

const resultByDomain = computed(() => new Map(allResults.value.map(result => [result.domain, result])))

// Keep saved rows in step with fresh checks (e.g. a saved name that RDAP
// later finds registered).
watch(allResults, list => {
  list.forEach(result => syncSaved(result.domain, getResultTone(result), getResultAction(result).href))
})

const resultRootTlds = computed(() =>
  Array.from(
    new Set(
      allResults.value
        .map(result => getRdapRootTld(result.domain))
        .filter((rootTld): rootTld is string => Boolean(rootTld)),
    ),
  ).sort(),
)

const resultRootTldKey = computed(() => resultRootTlds.value.join(','))

watch(resultRootTldKey, async rootTldKey => {
  const rootTlds = rootTldKey ? rootTldKey.split(',') : []

  if (rootTlds.length === 0) {
    rdapSupportByRootTld.value = {}
    rdapSupportLoading.value = false
    return
  }

  const missingRootTlds = rootTlds.filter(rootTld => !rdapSupportByRootTld.value[rootTld])
  if (missingRootTlds.length === 0) return

  const requestId = ++rdapSupportRequestId
  rdapSupportLoading.value = true

  const supportByRootTld = await getRdapSupportForRootTlds(missingRootTlds)

  if (requestId !== rdapSupportRequestId) return

  // A failed bootstrap fetch says nothing about the TLD; leave it unknown so
  // the next result change asks again instead of hiding RDAP for the session.
  const definitiveSupport = Object.fromEntries(
    Object.entries(supportByRootTld).filter(([, support]) => !support.retryable),
  )
  rdapSupportByRootTld.value = {
    ...rdapSupportByRootTld.value,
    ...definitiveSupport,
  }
  rdapSupportLoading.value = false
})

const totalResults = computed(() => allResults.value.length)

// Machine-readable state for agents reading the page. Documented in
// public/llms.txt; keep the two in step.
const checkState = computed<CheckState>(() => {
  if (linkInvalid.value) return 'invalid'
  if (!requested.value) return 'idle'
  if (isChecking.value) return 'checking'
  if (checkError.value) return 'error'
  if (pendingRdapIntent.value) return 'awaiting-consent'
  // A batch pauses between two questions, so no row need be waiting right now.
  if (pendingLinkVerify.value || isRdapBatchChecking.value || rdapPendingDomains.value.size > 0) return 'verifying'
  if (wasCancelled.value && skippedCount.value > 0) return 'cancelled'
  return 'done'
})

// One tile per requested ending, in curated order, so the board doesn't
// reshuffle as answers stream in.
const boardEntries = computed<BoardEntry[]>(() => {
  if (!requested.value) return []
  const { label, tlds } = requested.value

  return [...tlds].sort(compareTlds).map(tld => {
    const domain = `${label}${tld}`
    const result = resultByDomain.value.get(domain)
    const tone: BoardTone = result ? getResultTone(result) : isChecking.value ? 'pending' : 'skipped'
    return { domain, tld, tone, group: getTldGroupKey(tld) }
  })
})

const previewEntries = computed<BoardEntry[]>(() => {
  const label = draft.value.label || PLACEHOLDER_LABEL
  return [...draft.value.tlds].sort(compareTlds).map(tld => ({
    domain: `${label}${tld}`,
    tld,
    tone: 'pending' as const,
    group: getTldGroupKey(tld),
  }))
})

const catalogEntries = computed(() => (requested.value ? boardEntries.value : previewEntries.value))
const shownLabel = computed(() => requested.value?.label ?? (draft.value.label || PLACEHOLDER_LABEL))
const endingCodes = computed(() => getEndingCodes(boardEntries.value))

const progressTotal = computed(() => boardEntries.value.length)
const progressDone = computed(
  () => boardEntries.value.filter(entry => entry.tone !== 'pending' && entry.tone !== 'skipped').length,
)

// Footsteps for the pinned strip; long scans share one step between several
// endings so the strip stays a walk, not a wall.
const STRIP_STEPS = 24
const stripSteps = computed(() => {
  const total = progressTotal.value
  const count = Math.min(total, STRIP_STEPS)
  const walked = total ? Math.floor((progressDone.value / total) * count) : 0

  return Array.from({ length: count }, (_, index) => ({
    index,
    on: index < walked,
    latest: isChecking.value && index === walked - 1,
  }))
})
const skippedCount = computed(() => boardEntries.value.filter(entry => entry.tone === 'skipped').length)

// The pinned tally: filtered counts while a result filter is active.
const tally = computed(() => {
  const source = filtersActive.value
    ? {
        free: lists.value.free.length,
        unclear: lists.value.unclear.length,
        taken: lists.value.taken.length,
      }
    : counts.value
  return [
    { key: 'free', label: 'free', count: source.free },
    { key: 'unclear', label: 'unsure', count: source.unclear },
    { key: 'taken', label: 'taken', count: source.taken },
  ].filter(item => item.key === 'free' || item.count > 0)
})

// Said once when the check ends, and once when a batch of registry lookups
// ends; the running count is not live.
const finalAnnouncement = computed(() => {
  if (!requested.value || isChecking.value || isRdapBatchChecking.value) return ''
  const parts = tally.value.map(item => `${item.count} ${item.label}`)
  const stop = registryNotice.value
  return [`Check finished: ${parts.join(', ')}.`, stop?.title, stop?.body].filter(Boolean).join(' ')
})

// Scroll to a heading or panel and focus it. Plain buttons and prevented link
// clicks keep the #name=... fragment in the address bar.
const jumpTo = async (id: string) => {
  await nextTick()
  const element = document.getElementById(id)
  if (!element) return
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1')
  element.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  element.focus({ preventScroll: true })
}

const failedProviders = computed(() => getSilentProviders(allResults.value))

const matchesTldFilter = (result: DomainResult, filter: TldFilter) => {
  if (filter === 'all') return true
  return getTldGroupKey(getDomainTld(result.domain)) === filter
}

const filteredResults = computed(() => {
  const query = resultSearch.value.trim().toLowerCase()
  const tldQuery = query.startsWith('.') ? query : `.${query}`

  return allResults.value
    .filter(result => {
      const matchesSearch =
        !query || result.domain.toLowerCase().includes(query) || getDomainTld(result.domain).startsWith(tldQuery)

      return matchesSearch && matchesTldFilter(result, tldFilter.value)
    })
    .sort((a, b) => compareTlds(getDomainTld(a.domain), getDomainTld(b.domain)))
})

const filteredResultsCount = computed(() => filteredResults.value.length)

const lists = computed(() => groupResults(filteredResults.value))

const counts = computed(() => {
  const groups = groupResults(allResults.value)
  return { free: groups.free.length, unclear: groups.unclear.length, taken: groups.taken.length }
})

const UNSURE_PARTS = [
  {
    cause: 'no-answer',
    title: 'no answer',
    note: 'A DNS service did not answer for these domains. Check them again. This is as private as the first check.',
  },
  {
    cause: 'cannot-tell',
    title: 'DNS cannot tell',
    note: 'The registry can tell you if these domains are free, if it offers a lookup. A registrar can also tell you. Each of them sees the domain when you ask.',
  },
] as const

const unsureParts = computed(() => {
  const split = splitUnsureByCause(lists.value.unclear)
  return UNSURE_PARTS.map(part => ({ ...part, results: split[part.cause] })).filter(part => part.results.length > 0)
})

const TAKEN_NOTES: Record<TakenTone, string> = {
  expiring: 'The registration of these domains ended, but nobody else can register them yet.',
  forsale: 'The owners say in DNS that these domains are for sale. tiptil did not check the price or the link.',
  parked: 'Parked domains are often for sale.',
  taken: '',
  reserved: 'Nobody registered these domains, but the registry does not sell them.',
}

const takenParts = computed(() => splitTaken(lists.value.taken))
// "1 expiring · 2 for sale", so names worth a look show before the list opens.
const takenNote = computed(() =>
  takenParts.value
    .filter(part => part.tone !== 'taken')
    .map(part => `${part.results.length} ${TONE_LABELS[part.tone]}`)
    .join(' · '),
)

const variations = computed(() => {
  const label = requested.value?.label ?? ''
  return [`get${label}`, `${label}hq`, `${label}app`, `try${label}`, `${label}-co`].filter(
    candidate => candidate.length <= 63,
  )
})

const showToolbar = computed(() => boardEntries.value.length > TOOLBAR_THRESHOLD)

const getResultRootTld = (result: DomainResult) => getRdapRootTld(result.domain)

const getRdapSupport = (result: DomainResult) => {
  const rootTld = getResultRootTld(result)
  return rootTld ? rdapSupportByRootTld.value[rootTld] : undefined
}

const isRdapSupported = (result: DomainResult) => getRdapSupport(result)?.supported === true

const getRdapSupportState = (result: DomainResult): RdapSupportState => {
  const support = getRdapSupport(result)

  if (support?.supported === true) return 'supported'
  if (support?.supported === false) return 'unsupported'
  if (getResultGroup(result) !== 'taken' && rdapSupportLoading.value) return 'checking'

  return 'unknown'
}

// Free and unsure names whose registry can be asked now, retries included.
const rdapCandidates = computed(() => {
  const ask = (list: DomainResult[]) =>
    list.filter(result => canRequestRdapVerification(result) && isRdapSupported(result))
  return { free: ask(lists.value.free), unclear: ask(lists.value.unclear) }
})
const rdapCandidateCount = computed(() => rdapCandidates.value.free.length + rdapCandidates.value.unclear.length)

// A confirmed name can come from the unsure list, so what DNS said is claimed
// only for the others.
const freeNote = computed(() => {
  const { free } = lists.value
  const confirmed = free.filter(result => getResultTone(result) === 'confirmed').length
  const noLookup = free.filter(result => hasNoLookup(result, getRdapSupportState(result))).length
  const parts: string[] = []

  if (confirmed > 0) {
    parts.push(`The registry has no record of ${confirmed < free.length ? 'the confirmed' : 'these'} domains.`)
  }
  if (confirmed < free.length) {
    const which = confirmed > 0 ? 'the others' : 'these domains'
    parts.push(
      `${firstProvider} has no record of ${which}, and a second DNS service, ${secondProvider}, gave the same answer.`,
    )
  }
  if (rdapSupportLoading.value) {
    parts.push('Finding out which registries offer a lookup…')
  } else {
    if (rdapCandidates.value.free.length > 0) {
      parts.push('A domain that expired a short time ago can look the same, so ask the registry before you buy one.')
    }
    if (noLookup > 0) {
      parts.push(`For ${noLookup} of ${confirmed > 0 ? 'them' : 'these domains'}, the registry offers no lookup.`)
    }
  }
  return parts.join(' ')
})

// One action asks about every candidate. It sits in the first list on the page.
const batchGroup = computed(() => {
  if (rdapCandidateCount.value < 2) return null
  return lists.value.free.length ? 'free' : 'unclear'
})

const rdapGroupActionLabel = computed(() => {
  if (isRdapBatchChecking.value) return 'asking the registries…'
  const { free, unclear } = rdapCandidates.value
  return free.length && unclear.length
    ? `ask the registries about ${free.length} free and ${unclear.length} unsure`
    : `ask the registries about all ${rdapCandidateCount.value}`
})

// The names a stopped batch left out, as long as they can still be asked.
const notAskedDomains = computed(() =>
  registryStop.value.notAsked.filter(domain => {
    const result = resultByDomain.value.get(domain)
    return result && canVerifyRdap(result)
  }),
)

const registryNotice = computed(() => {
  if (isRdapBatchChecking.value || notAskedDomains.value.length === 0) return null
  return describeRegistryStop(registryStop.value.servers, notAskedDomains.value)
})

// What the consent box says will be sent.
const pendingBatchCounts = computed(() => {
  const asked = (pendingRdapIntent.value?.domains ?? []).map(domain => resultByDomain.value.get(domain))
  const freeCount = asked.filter(result => result && getResultGroup(result) === 'free').length
  return { freeCount, unsureCount: asked.length - freeCount }
})

const countTldGroup = (filter: TldFilter) => allResults.value.filter(result => matchesTldFilter(result, filter)).length

const tldFilterOptions = computed<Array<{ value: TldFilter; label: string; count: number }>>(() => {
  const options: Array<{ value: TldFilter; label: string; count: number }> = [
    { value: 'all', label: 'all', count: totalResults.value },
    { value: 'popular', label: 'popular', count: countTldGroup('popular') },
    { value: 'country', label: 'country', count: countTldGroup('country') },
    { value: 'modern', label: 'modern', count: countTldGroup('modern') },
  ]
  return options.filter(option => option.value === 'all' || option.count > 0 || tldFilter.value === option.value)
})

const filtersActive = computed(() => resultSearch.value.trim().length > 0 || tldFilter.value !== 'all')

const clearResultFilters = () => {
  resultSearch.value = ''
  tldFilter.value = 'all'
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const focusDomain = async (domain: string) => {
  const result = resultByDomain.value.get(domain)
  if (!result) return

  if (!filteredResults.value.some(candidate => candidate.domain === domain)) {
    clearResultFilters()
  }

  if (getResultGroup(result) === 'taken') showTaken.value = true

  await nextTick()
  const element = document.getElementById(`result-${domain}`)
  if (!element) return

  element.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  element.focus({ preventScroll: true })
  highlightedDomain.value = domain
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedDomain.value = ''
  }, 1800)
}

const handleToggleSave = (domain: string) => {
  const result = resultByDomain.value.get(domain)
  if (!result) return
  toggleSaved({ domain, tone: getResultTone(result), href: getResultAction(result).href })
}

const canVerifyRdap = (result: DomainResult) =>
  !isChecking.value && canRequestRdapVerification(result) && isRdapSupported(result)

const isRdapPending = (domain: string) => rdapPendingDomains.value.has(domain)

// What every result row needs from the page.
const rowProps = (result: DomainResult) => ({
  result,
  code: endingCodes.value.get(result.domain),
  rdapSupportState: getRdapSupportState(result),
  showRdapAction: canVerifyRdap(result),
  rdapChecking: isRdapPending(result.domain),
  saved: isSaved(result.domain),
  highlighted: highlightedDomain.value === result.domain,
})

const isRdapPrivacyPromptFor = (domain: string) =>
  pendingRdapIntent.value?.type === 'single' && pendingRdapIntent.value.domains.includes(domain)

const setRdapPending = (domain: string, pending: boolean) => {
  const nextPendingDomains = new Set(rdapPendingDomains.value)

  if (pending) {
    nextPendingDomains.add(domain)
  } else {
    nextPendingDomains.delete(domain)
  }

  rdapPendingDomains.value = nextPendingDomains
}

// The registry's answer can move a row to another list, such as the closed
// list of taken names. Follow it there, unless the visitor went on elsewhere.
const followMovedRow = (domain: string, groupBefore: ResultGroupKey) => {
  const result = resultByDomain.value.get(domain)
  if (!result || getResultGroup(result) === groupBefore) return
  const active = document.activeElement
  const stayed = !active || active === document.body || active.closest(`[data-domain="${domain}"]`)
  if (stayed) void focusDomain(domain)
}

// Aborted when a new search starts, so a batch never outlives its search.
let searchEnd = new AbortController()

const askRegistry = async (domain: string): Promise<AskOutcome> => {
  // The row can be settled, or gone, by the time its turn comes.
  const result = resultByDomain.value.get(domain)
  if (!result || !canVerifyRdap(result)) return 'skipped'

  setRdapPending(domain, true)
  try {
    const answered = await verifyDomainWithRdap(domain)
    return isTransientRdapFailure(answered?.rdapVerification) ? 'failed' : 'answered'
  } catch (error) {
    console.error(`[RDAP] Verification failed for ${domain}:`, error)
    return 'failed'
  } finally {
    setRdapPending(domain, false)
  }
}

const registryQueue = createRegistryQueue({ ask: askRegistry })

const runRdapIntent = async (intent: RdapIntent) => {
  const { signal } = searchEnd
  const questions = Array.from(new Set(intent.domains)).flatMap(domain => {
    const result = resultByDomain.value.get(domain)
    return result && canVerifyRdap(result) && !isRdapPending(domain)
      ? [{ domain, baseUrl: getRdapSupport(result)?.baseUrl, group: getResultGroup(result) }]
      : []
  })
  const [first] = questions
  if (!first) return

  if (intent.type === 'single') {
    // A batch can be busy with the same server; the row shows that it waits.
    setRdapPending(first.domain, true)
    await registryQueue.run(questions, signal)
    if (signal.aborted) return
    setRdapPending(first.domain, false)
    followMovedRow(first.domain, first.group)
    return
  }

  if (rdapBatchCount.value === 0) registryStop.value = { servers: 0, notAsked: [] }
  rdapBatchCount.value++
  const { stopped, notAsked } = await registryQueue.run(questions, signal)
  if (signal.aborted) return
  rdapBatchCount.value--
  registryStop.value = {
    servers: registryStop.value.servers + stopped.length,
    notAsked: [...registryStop.value.notAsked, ...notAsked],
  }
}

const requestRdapVerification = (domains: string[]) => {
  if (domains.length === 0) return
  // One name gets its question next to its own row.
  const intent: RdapIntent = { type: domains.length === 1 ? 'single' : 'batch', domains }

  if (!rdapPrivacyAcknowledged.value) {
    pendingRdapIntent.value = intent
    return
  }

  void runRdapIntent(intent)
}

const handleVerifyRdap = (domain: string) => {
  const result = allResults.value.find(candidate => candidate.domain === domain)
  if (!result || !canVerifyRdap(result)) return

  requestRdapVerification([domain])
}

const handleVerifyAllRdap = () => {
  requestRdapVerification([...rdapCandidates.value.free, ...rdapCandidates.value.unclear].map(result => result.domain))
}

const confirmRdapPrivacy = () => {
  rdapPrivacyAcknowledged.value = true
  try {
    localStorage.setItem(RDAP_PRIVACY_ACK_KEY, '1')
  } catch {
    // Acknowledgement holds for this visit only.
  }
  const intent = pendingRdapIntent.value
  pendingRdapIntent.value = null

  if (intent) {
    void runRdapIntent(intent)
  }
}

const cancelRdapPrivacy = () => {
  pendingRdapIntent.value = null
  const opener = consentOpener
  consentOpener = null
  void nextTick(() => {
    if (opener?.isConnected) opener.focus()
  })
}

// Keyboard: when a consent box opens, focus moves to its confirm button; closing
// it without confirming returns focus to the control that opened it.
let consentOpener: HTMLElement | null = null
watch(pendingRdapIntent, async (intent, previous) => {
  if (!intent || previous) return
  const active = document.activeElement
  consentOpener = active instanceof HTMLElement && active !== document.body ? active : null
  await nextTick()
  document.querySelector<HTMLElement>('[data-consent-confirm]')?.focus()
})

const runCheck = async (label: string, tlds: string[]) => {
  checkError.value = ''
  pendingRdapIntent.value = null
  searchEnd.abort()
  searchEnd = new AbortController()
  rdapPendingDomains.value = new Set()
  rdapBatchCount.value = 0
  registryStop.value = { servers: 0, notAsked: [] }

  try {
    await checkDomains(label, tlds)
  } catch (error) {
    checkError.value = error instanceof Error ? error.message : String(error)
  }
}

const handleSubmit = async (data: { domain: string; tlds: string[] }) => {
  linkInvalid.value = false
  if (!applyingLink) linkIgnored.value = []
  const label = data.domain.trim().toLowerCase()
  requested.value = { label, tlds: data.tlds.map(tld => tld.toLowerCase()) }
  addRecent(label)
  showTaken.value = false
  clearResultFilters()
  await runCheck(label, data.tlds)
}

// Re-running reuses cached definitive results, so this effectively resumes.
const rerunRequested = async () => {
  if (!requested.value) return
  await runCheck(requested.value.label, requested.value.tlds)
}

const handleCancel = () => {
  cancelCheck()
}

// --- Links ---------------------------------------------------------------
// A search can be opened from a link such as #name=lumen&groups=popular, and
// the address bar follows the search, so any search can be shared or built by
// an agent. Format and parameters: utils/urlState.ts and public/llms.txt.

const linkIgnored = ref<string[]>([])
// The last link asked for a check that could not start: the name failed
// validation, or none of its endings is one tiptil checks.
const linkInvalid = ref(false)
// Ask the registries about free and unsure names once the linked check ends. The usual
// consent step still applies before any registry is contacted.
const pendingLinkVerify = ref(false)
let applyingLink = false
let linkReady = false
let lastWrittenHash = ''
let hashWriteTimer: ReturnType<typeof setTimeout> | undefined

const applyLinkRequest = async (request: UrlRequest) => {
  linkIgnored.value = request.ignored
  pendingLinkVerify.value = false

  if (isChecking.value) {
    cancelCheck()
    // The form reads `checking` from a prop, which updates on the next render.
    await nextTick()
  }

  applyingLink = true
  let started = false
  try {
    started = formRef.value?.load({ name: request.name, tlds: request.tlds, submit: request.run }) ?? false
  } finally {
    applyingLink = false
  }
  if (!started) {
    linkInvalid.value = Boolean(request.name) && request.run
    return
  }

  // Submitting clears the result filters, so the link's view is set after.
  if (request.search) resultSearch.value = request.search
  if (request.filter) tldFilter.value = request.filter
  if (request.taken !== undefined) showTaken.value = request.taken
  pendingLinkVerify.value = request.verify
}

watch([pendingLinkVerify, isChecking, rdapSupportLoading], async ([pending, checking, loading]) => {
  if (!pending || checking || loading) return
  // Results that just arrived may still start a registry-support lookup.
  await nextTick()
  if (!pendingLinkVerify.value || isChecking.value || rdapSupportLoading.value) return
  pendingLinkVerify.value = false
  handleVerifyAllRdap()
})

const writeHash = (hash: string) => {
  lastWrittenHash = hash
  if (location.hash === hash) return
  try {
    // Keep the router's history state; replace, so typing in the result
    // search does not pile up history entries.
    history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`)
  } catch {
    // Safari limits how often the URL can change; the next write catches up.
  }
}

watch(
  () =>
    requested.value &&
    buildUrlHash({
      label: requested.value.label,
      tlds: requested.value.tlds,
      search: resultSearch.value,
      filter: tldFilter.value,
      taken: showTaken.value,
    }),
  hash => {
    if (!hash || !linkReady) return
    clearTimeout(hashWriteTimer)
    hashWriteTimer = setTimeout(() => writeHash(hash), 250)
  },
)

const handleHashChange = () => {
  // Plain anchors such as #saved are navigation, not a new search.
  if (!isStateHash(location.hash) || location.hash === lastWrittenHash) return
  lastWrittenHash = location.hash
  void applyLinkRequest(parseUrlRequest(readUrlParams(location.hash, '')))
}

onMounted(() => {
  const search = new URLSearchParams(location.search)
  const linkKeys = URL_PARAM_KEYS.filter(key => search.has(key))

  // A ?query reached the server before this ran; move it into the fragment so
  // the name is not sent again on reload or when the link is shared.
  if (linkKeys.length > 0 && !isStateHash(location.hash)) {
    const moved = new URLSearchParams()
    linkKeys.forEach(key => search.getAll(key).forEach(value => moved.append(key, value)))
    linkKeys.forEach(key => search.delete(key))
    const rest = search.toString()
    try {
      history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}#${moved.toString()}`)
    } catch {
      // Keep going with the parameters as they are.
    }
  }

  if (isStateHash(location.hash)) {
    lastWrittenHash = location.hash
    void applyLinkRequest(parseUrlRequest(readUrlParams(location.hash, '')))
  }

  linkReady = true
  window.addEventListener('hashchange', handleHashChange)
})

onUnmounted(() => {
  clearTimeout(hashWriteTimer)
  window.removeEventListener('hashchange', handleHashChange)
})

// --- WebMCP --------------------------------------------------------------
// Where the browser offers WebMCP (document.modelContext), an agent in this tab can
// run the same search and read the same results as the visitor. The tools
// (utils/webmcp.ts) drive this page, so the registry step keeps its consent.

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

const webMcpHost: WebMcpHost = {
  snapshot: () => ({
    state: checkState.value,
    label: requested.value?.label,
    tlds: requested.value?.tlds ?? [],
    results: allResults.value,
    ignored: linkIgnored.value,
    notAsked: notAskedDomains.value,
    invalidReason: linkInvalid.value
      ? formRef.value?.errorMessage || 'None of the endings given is one tiptil checks.'
      : undefined,
    checkError: checkError.value || undefined,
    rdapSupport: getRdapSupportState,
  }),
  applyRequest: applyLinkRequest,
  // Which registries offer a lookup is fetched once results arrive.
  registrySupportReady: async () => {
    await nextTick()
    await until(() => !rdapSupportLoading.value, 10_000)
  },
  verifiable: async () => {
    await webMcpHost.registrySupportReady()
    return allResults.value.filter(canVerifyRdap).map(result => result.domain)
  },
  requestVerify: domains => {
    if (domains.length === 0) return { status: 'nothing-to-verify' }
    // The consent box sits with the results, so they must be in view.
    if (!rdapPrivacyAcknowledged.value) clearResultFilters()
    requestRdapVerification(domains)
    return { status: pendingRdapIntent.value ? 'awaiting-consent' : 'started', domains }
  },
  waitWhile: async (busy, timeoutMs) => {
    await until(() => !busy.includes(checkState.value), timeoutMs)
    return checkState.value
  },
  hasRegistryConsent: () => rdapPrivacyAcknowledged.value,
}

let unregisterWebMcp = () => {}
onMounted(() => {
  // data-webmcp on <html> says whether the tools registered; see llms.txt.
  unregisterWebMcp = registerWebMcpTools(webMcpHost, window, status => {
    document.documentElement.dataset.webmcp = status
  })
})
onUnmounted(() => unregisterWebMcp())
</script>

<style scoped>
.page {
  width: min(100% - 48px, 1400px);
  margin: 0 auto;
}

/* Masthead: the catalog's cover strip, closed by the printer's red rule. */
.masthead {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  gap: 0 22px;
  align-items: end;
  padding: 26px 0 14px;
  border-bottom: 2px solid var(--tt-red);
}

.brand {
  display: block;
  color: var(--tt-ink);
  text-decoration: none;
}

.brand-mark {
  font-size: 3.6rem;
}

.masthead-title {
  margin: 0;
  padding: 4px 0 1px 22px;
  border-left: 2px solid var(--tt-ink);
  font-size: 2.6rem;
  line-height: 0.82;
}

.masthead-tag {
  margin: 0;
  padding-bottom: 2px;
  color: var(--tt-ink-2);
  font-size: 0.8rem;
  line-height: 1.25;
}

.topnav {
  display: flex;
  gap: 22px;
  align-items: center;
  align-self: start;
  padding-top: 6px;
}

.topnav-link {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 4px 0;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
}

.topnav-link:hover {
  text-decoration: underline;
  text-decoration-thickness: 1.5px;
  text-underline-offset: 4px;
}

.topnav-count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 18px;
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 3px;
  color: var(--tt-paper);
  background: var(--tt-biro);
  font-size: 0.74rem;
  font-variant-numeric: tabular-nums;
}

/* Half-inked circle: day and night editions of the same sheet. */
.theme-glyph {
  width: 11px;
  height: 11px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 50%;
  background: linear-gradient(90deg, var(--tt-ink) 50%, transparent 50%);
}

/*
 * The spread: index, catalog and the right rail sit side by side, separated by
 * ink rules like columns on a printed page. How it works runs under the form;
 * the rail (progress, then saved names) stays in view while the catalog
 * scrolls. Saved lives away from Recent so the two name lists never touch.
 */
.spread {
  display: grid;
  grid-template-columns: minmax(290px, 1fr) minmax(0, 1.9fr) minmax(280px, 0.95fr);
  grid-template-areas:
    'index catalog map'
    'side catalog map';
  grid-template-rows: auto 1fr;
  column-gap: 30px;
  padding: 34px 0 64px;
}

.index-col {
  grid-area: index;
  min-width: 0;
}

.catalog-col {
  grid-area: catalog;
  min-width: 0;
  padding-left: 30px;
  border-left: 1.5px solid var(--tt-ink);
}

.map-col {
  grid-area: map;
  min-width: 0;
  padding-left: 30px;
  border-left: 1.5px solid var(--tt-ink);
}

.rail {
  position: sticky;
  top: calc(env(safe-area-inset-top, 0px) + 14px);
  display: grid;
  gap: 22px;
  max-height: calc(100vh - 28px);
  /* A long saved list scrolls inside the rail; the padding keeps focus
     rings clear of the scroll edge. */
  margin: -6px;
  padding: 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.side-col {
  grid-area: side;
  display: grid;
  gap: 22px;
  align-content: start;
  min-width: 0;
  padding-top: 40px;
}

.progress-strip {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  align-items: center;
  min-height: 24px;
  margin: -8px 0 18px;
  padding: 10px 0;
  border-bottom: 1.5px solid var(--tt-ink);
  color: var(--tt-ink-2);
  background-color: var(--tt-paper);
  background-image: var(--tt-grain);
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.strip-text {
  color: var(--tt-ink);
}

.strip-filtered {
  color: var(--tt-ink-2);
}

.tally {
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
}

button.tally {
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--tt-hair);
  text-underline-offset: 4px;
}

button.tally:hover {
  text-decoration-color: currentColor;
}

.tally b {
  color: var(--tt-ink);
  font-size: 1.05rem;
  font-weight: 850;
}

.tally.free,
.tally.free b {
  color: var(--tt-biro);
}

.strip-clear {
  margin-left: auto;
  text-transform: none;
}

/* A jumped-to heading must not hide under the pinned strip. */
.results h3[id^='group-'] {
  scroll-margin-top: 72px;
}

.strip-steps {
  display: none;
  gap: 4px;
  align-items: center;
}

.strip-steps i {
  width: 4px;
  height: 7px;
  border-radius: 50%;
  background: var(--tt-hair);
  transition: background-color 300ms ease;
}

.strip-steps i:nth-child(odd) {
  transform: translateY(-2px) rotate(-12deg);
}
.strip-steps i:nth-child(even) {
  transform: translateY(2px) rotate(12deg);
}

.strip-steps i.on {
  background: var(--tt-ink-2);
}

.strip-steps i.latest {
  background: var(--tt-red);
}

.index-col h1 {
  margin: 0;
  font-size: clamp(3.1rem, 5vw, 5.3rem);
  line-height: 0.86;
  letter-spacing: -0.005em;
  text-wrap: balance;
}

.lede {
  max-width: 40ch;
  margin: 18px 0 26px;
  color: var(--tt-ink-2);
  font-size: 1.02rem;
  line-height: 1.55;
}

/* Catalog header */
.catalog-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 22px;
}

.catalog-title {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  margin: 0;
  font-weight: 400;
}

.catalog-title .tt-display {
  font-size: 2.1rem;
}

.catalog-for {
  color: var(--tt-ink-2);
  font-size: 1rem;
}

.catalog-label {
  color: var(--tt-ink);
  font-size: 1.15rem;
  font-weight: 500;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 0;
  color: var(--tt-ink-2);
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.notice {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
  padding: 10px 14px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 8px;
  color: var(--tt-ink-2);
  background: var(--tt-paper-hi);
  font-size: 0.875rem;
}

.notice p {
  margin: 0;
}

.notice.link-notice {
  display: block;
}

.notice strong {
  color: var(--tt-ink);
}

.notice.warn {
  border-style: dashed;
}

.notice.danger {
  border-color: var(--tt-red-ink);
}

.notice.danger strong {
  color: var(--tt-red-ink);
}

.notice.registry-notice {
  margin: 14px 0;
}

details.notice {
  display: block;
}

details.notice summary {
  color: var(--tt-ink);
  cursor: pointer;
}

details.notice ul {
  margin: 8px 0 0;
  padding-left: 18px;
}

.results {
  margin-top: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  margin-top: 30px;
}

.toolbar-filter {
  position: relative;
  flex: 0 1 260px;
}

.toolbar-filter svg {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--tt-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  transform: translateY(-50%);
}

.toolbar-filter input {
  width: 100%;
  height: 38px;
  padding: 0 12px 0 34px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.875rem;
}

.toolbar-filter input:focus {
  outline: 2px solid var(--tt-biro);
  outline-offset: 2px;
}

/* Joined boxes, like tabs cut into the edge of a catalog. */
.segmented {
  display: inline-flex;
}

.segmented button {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 38px;
  padding: 0 12px;
  border: 1.5px solid var(--tt-ink);
  color: var(--tt-ink);
  background: transparent;
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  cursor: pointer;
}

.segmented button + button {
  margin-left: -1.5px;
}

.segmented button:first-child {
  border-radius: var(--tt-radius) 0 0 var(--tt-radius);
}

.segmented button:last-child {
  border-radius: 0 var(--tt-radius) var(--tt-radius) 0;
}

.segmented button span {
  color: var(--tt-ink-3);
  font-variant-numeric: tabular-nums;
}

.segmented button[aria-pressed='true'] {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.segmented button[aria-pressed='true'] span {
  color: var(--tt-paper);
  opacity: 0.7;
}

.empty-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  margin: 24px 0 0;
  color: var(--tt-ink-2);
}

/* Groups: each answer gets its own listing, ruled off in ink. */
.group {
  margin-top: 46px;
}

.group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  padding-bottom: 12px;
  border-bottom: 2px solid var(--tt-ink);
}

.group-title {
  margin: 0;
  font-size: 1.9rem;
}

.group.taken .group-title {
  color: var(--tt-ink-2);
}

/* The free listing's heading is circled by the same pen as the cells. */
.circled {
  position: relative;
  display: inline-block;
  padding: 0 6px;
}

.title-loop {
  --pen-width: 1.8;
  top: -26%;
  left: -12%;
  width: 124%;
  height: 152%;
}

.count {
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 22px;
  padding: 0 6px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 3px;
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.group-note {
  flex: 1 1 260px;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
}

.group-action {
  margin-left: auto;
}

.rows {
  display: grid;
}

.taken-peek {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  width: 100%;
  margin-top: 14px;
  padding: 0;
  border: 0;
  color: var(--tt-ink-3);
  background: none;
  font-size: 0.85rem;
  line-height: 2;
  text-align: left;
  cursor: pointer;
}

.taken-peek span {
  text-decoration: line-through;
  text-decoration-color: var(--tt-graphite);
  text-decoration-thickness: 1px;
}

.taken-peek span.peek-label {
  flex-basis: auto;
  color: var(--tt-ink-2);
  font-family: var(--tt-display);
  font-size: 0.72rem;
  font-stretch: 75%;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-decoration: none;
  text-transform: uppercase;
}

/* Sub-lists inside a group: a caps subhead, a count and one plain line. */
.subgroup {
  margin-top: 22px;
}

.subhead {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  padding-bottom: 8px;
  border-bottom: 1.5px solid var(--tt-ink);
}

.subhead-title {
  margin: 0;
  font-family: var(--tt-display);
  font-size: 0.85rem;
  font-stretch: 75%;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.subhead-count {
  color: var(--tt-ink-2);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.subhead-note {
  flex: 1 1 260px;
  margin: 0;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
}

.taken-peek:hover {
  color: var(--tt-ink-2);
}

.taken-peek span:is(.expiring, .forsale, .parked) {
  color: var(--tt-biro);
}

/* No free names */
.none-free {
  margin-top: 42px;
  padding: 20px 22px;
  border: 2px dashed var(--tt-ink);
  border-radius: var(--tt-radius-panel);
}

.none-free-title {
  margin: 0;
  font-size: 1.6rem;
  line-height: 0.95;
}

.none-free-body {
  margin: 8px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.9rem;
}

.variations {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.variation {
  height: 32px;
  padding: 0 12px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 4px;
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.85rem;
  cursor: pointer;
  transition: box-shadow 140ms ease;
}

.variation:hover {
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper-hi),
    inset 0 0 0 2.5px var(--tt-ink);
}

/* How it works: numbered boxes, as in a catalog's visitor notes. */
.how {
  padding: 14px 16px 16px;
}

.how-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
}

.how ol {
  display: grid;
  gap: 14px;
  margin: 12px 0 0;
  padding: 0;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
  line-height: 1.5;
  list-style: none;
}

.how li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 12px;
}

.how-n {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 3px;
  color: var(--tt-ink);
  font-family: var(--tt-display);
  font-size: 0.85rem;
  font-stretch: 70%;
  font-weight: 850;
}

.how strong {
  display: block;
  color: var(--tt-ink);
  font-weight: 650;
}

/* Imprint: the back page of the catalog. */
.imprint {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 22px;
  align-items: center;
  padding: 16px 0 40px;
  border-top: 2px solid var(--tt-ink);
  color: var(--tt-ink-2);
  font-size: 0.84rem;
}

.imprint p {
  max-width: 70ch;
  margin: 0;
}

.imprint-mark {
  font-size: 1.9rem;
}

/*
 * Narrower: the progress map joins the index column and scrolls with it, so a
 * pinned strip of footsteps takes over during a check.
 */
@media (max-width: 1180px) {
  .spread {
    grid-template-columns: minmax(280px, 1fr) minmax(0, 1.8fr);
    grid-template-areas:
      'index catalog'
      'progress catalog'
      'saved catalog'
      'side catalog';
    grid-template-rows: auto auto auto 1fr;
  }

  /* The rail dissolves: its panels become cells of the spread. */
  .map-col,
  .rail {
    display: contents;
  }

  .rail-progress {
    grid-area: progress;
    margin-top: 30px;
  }

  .rail-saved {
    grid-area: saved;
    margin-top: 22px;
  }

  .side-col {
    padding-top: 22px;
  }

  .strip-steps {
    display: flex;
  }

  .masthead-tag {
    display: none;
  }

  .masthead {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
  }
}

@media (max-width: 820px) {
  .spread {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'index'
      'catalog'
      'progress'
      'saved'
      'side';
    grid-template-rows: none;
    padding-top: 24px;
  }

  .catalog-col {
    margin-top: 34px;
    padding: 26px 0 0;
    border-top: 2px solid var(--tt-ink);
    border-left: 0;
  }

  .rail-saved {
    margin-top: 40px;
  }

  .side-col {
    padding-top: 22px;
  }

  .masthead {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px 16px;
    padding-top: 18px;
  }

  .masthead-title {
    font-size: 1.9rem;
  }

  .topnav {
    grid-column: 1 / -1;
    padding-top: 0;
  }
}

@media (max-width: 640px) {
  .page {
    width: min(100% - 32px, 1400px);
  }

  .brand-mark {
    font-size: 2.9rem;
  }

  .masthead-title {
    padding-left: 14px;
    font-size: 1.55rem;
  }

  .topnav {
    gap: 16px;
  }

  .topnav-link:first-child {
    display: none;
  }

  .index-col h1 {
    font-size: 3.2rem;
  }

  .lede {
    margin-bottom: 22px;
    font-size: 0.98rem;
  }

  .group-action {
    margin-left: 0;
  }
}
</style>

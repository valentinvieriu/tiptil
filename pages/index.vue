<template>
  <div class="page">
    <header class="topbar">
      <a href="/" class="brand" aria-label="tiptil, home">
        <TiptilMark class="brand-mark" />
      </a>
      <nav class="topnav" aria-label="Page">
        <a href="#how-it-works" class="topnav-link">how it works</a>
        <button
          type="button"
          class="topnav-link theme-toggle"
          :aria-pressed="isLight"
          :title="isLight ? 'Switch to night' : 'Switch to first light'"
          @click="toggleTheme"
        >
          <span class="theme-dot" aria-hidden="true"></span>
          {{ isLight ? 'night' : 'first light' }}
        </button>
        <a href="#saved" class="topnav-link">
          saved<span v-if="saved.length" class="topnav-count">{{ saved.length }}</span>
        </a>
      </nav>
    </header>

    <div class="layout">
      <main class="main-col">
        <section class="intro" aria-labelledby="page-title">
          <h1 id="page-title" class="tt-say">is your name still free?</h1>
          <p class="lede">
            Type a name and tiptil checks every ending from your browser,
            without tipping off a single registrar.
          </p>
          <DomainForm
            ref="formRef"
            :checking="isChecking"
            :recent="recent"
            @submit="handleSubmit"
            @cancel="handleCancel"
            @clear-recent="clearRecent"
          />
        </section>

        <section v-if="requested" class="results" aria-labelledby="results-title">
          <header class="results-head">
            <h2 id="results-title">
              results for <span class="mono results-label">{{ requested.label }}</span>
            </h2>
            <p class="summary" aria-live="polite">
              <template v-if="isChecking">
                <span class="tt-say">checking…</span>
              </template>
              <template v-else>
                <!-- Numbers stay in the text face; Fanwood's old-style figures read as "1 5". -->
                <span class="sum free"><b>{{ counts.free }}</b> <span class="tt-say">free</span></span>
                <span v-if="counts.unclear" class="sum unsure"><b>{{ counts.unclear }}</b> <span class="tt-say">unsure</span></span>
                <span v-if="counts.premium" class="sum premium"><b>{{ counts.premium }}</b> <span class="tt-say">premium</span></span>
                <span class="sum taken"><b>{{ counts.taken }}</b> <span class="tt-say">taken</span></span>
              </template>
            </p>
          </header>

          <!-- Footsteps: one step per answer (or per few, on long scans). -->
          <div
            class="trail"
            role="progressbar"
            aria-label="Endings checked"
            :aria-valuenow="progressDone"
            aria-valuemin="0"
            :aria-valuemax="progressTotal"
          >
            <span class="steps" aria-hidden="true">
              <i
                v-for="step in trailSteps"
                :key="step.index"
                :class="{ on: step.on, latest: step.latest }"
              ></i>
            </span>
            <span class="trail-text">
              {{ isChecking ? `checking ${progressDone} of ${progressTotal}` : `${progressDone} of ${progressTotal} checked` }}
            </span>
          </div>

          <div v-if="checkError" class="notice danger" role="alert">
            <p><strong>The check stopped unexpectedly.</strong> {{ checkError }}</p>
            <button type="button" class="tt-quiet" @click="rerunRequested">try again</button>
          </div>

          <div v-else-if="wasCancelled && skippedCount > 0" class="notice">
            <p><span class="tt-say">stopped.</span> {{ skippedCount }} {{ skippedCount === 1 ? 'ending wasn’t' : 'endings weren’t' }} checked.</p>
            <button type="button" class="tt-quiet" @click="rerunRequested">check the rest</button>
          </div>

          <div v-if="failedProviders.length" class="notice warn">
            <p>
              <strong>{{ joinNames(failedProviders) }} {{ failedProviders.length === 1 ? 'isn’t' : 'aren’t' }} responding.</strong>
              Results rely on fewer resolvers, so more names may end up unsure.
            </p>
          </div>

          <details v-if="progress.errors && progress.errors.length" class="notice warn">
            <summary>{{ progress.errors.length }} {{ progress.errors.length === 1 ? 'lookup' : 'lookups' }} hit an error</summary>
            <ul>
              <li v-for="(error, index) in progress.errors" :key="index">{{ error }}</li>
            </ul>
          </details>

          <TldBoard :entries="boardEntries" class="results-board" @select="focusDomain" />

          <div v-if="showToolbar" class="toolbar">
            <label class="toolbar-filter">
              <span class="visually-hidden">Filter results by ending</span>
              <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
              <input v-model="resultSearch" type="search" class="mono" placeholder="filter, e.g. .de" autocomplete="off" spellcheck="false" />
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
            <button v-if="filtersActive" type="button" class="tt-quiet" @click="clearResultFilters">
              clear filter
            </button>
          </div>

          <p v-if="filtersActive && filteredResultsCount === 0" class="empty-filter">
            No results match this filter.
            <button type="button" class="tt-quiet" @click="clearResultFilters">show everything</button>
          </p>

          <!-- Free -->
          <section v-if="lists.free.length" class="group free" aria-labelledby="group-free">
            <header class="group-head">
              <h3 id="group-free" class="group-title tt-say">free</h3>
              <span class="count">{{ lists.free.length }}</span>
              <span class="group-note">
                {{ providerNamesText }} found no record, and a second check agreed.
                <template v-if="rdapSupportLoading">Checking which registries allow lookups…</template>
                <template v-else-if="rdapUnsupportedCandidateCount > 0">
                  {{ rdapUnsupportedCandidateCount }} can’t be confirmed with a registry.
                </template>
              </span>
              <button
                v-if="rdapCandidateResults.length > 1"
                type="button"
                class="tt-quiet group-action"
                :disabled="isChecking || isRdapBatchChecking"
                @click="handleVerifyAllRdap"
              >
                <span v-if="isRdapBatchChecking" class="tt-spinner" aria-hidden="true"></span>
                {{ rdapGroupActionLabel }}
              </button>
            </header>

            <div
              v-if="pendingRdapIntent?.type === 'batch'"
              class="consent"
              role="alertdialog"
              aria-labelledby="consent-batch-title"
              aria-describedby="consent-batch-body"
            >
              <div>
                <p id="consent-batch-title" class="consent-title tt-say">ask the registries directly?</p>
                <p id="consent-batch-body" class="consent-body">
                  This sends {{ pendingRdapDomainCount }} exact {{ pendingRdapDomainCount === 1 ? 'name' : 'names' }}
                  to the registry behind each ending (RDAP). Registries can log the name, your IP address and the time.
                  tiptil will remember your answer on this device.
                </p>
              </div>
              <div class="consent-actions">
                <button type="button" class="tt-btn tt-btn-moon tt-btn-sm" @click="confirmRdapPrivacy">ask the registries</button>
                <button type="button" class="tt-quiet" @click="cancelRdapPrivacy">not now</button>
              </div>
            </div>

            <div class="rows">
              <template v-for="result in lists.free" :key="result.domain">
                <DomainResult
                  :result="result"
                  :rdap-support-state="getRdapSupportState(result)"
                  :show-rdap-action="canVerifyRdap(result)"
                  :rdap-checking="isRdapPending(result.domain)"
                  :can-save="true"
                  :saved="isSaved(result.domain)"
                  :highlighted="highlightedDomain === result.domain"
                  @verify-rdap="handleVerifyRdap"
                  @toggle-save="handleToggleSave"
                />
                <div
                  v-if="isRdapPrivacyPromptFor(result.domain)"
                  class="consent consent-row"
                  role="alertdialog"
                  :aria-label="`Confirm ${result.domain} with the registry`"
                >
                  <div>
                    <p class="consent-title tt-say">ask the {{ splitDomain(result.domain).tld }} registry directly?</p>
                    <p class="consent-body">
                      This sends <span class="mono">{{ result.domain }}</span> to the registry (RDAP). It can log the name,
                      your IP address and the time. tiptil will remember your answer on this device.
                    </p>
                  </div>
                  <div class="consent-actions">
                    <button type="button" class="tt-btn tt-btn-moon tt-btn-sm" @click="confirmRdapPrivacy">ask the registry</button>
                    <button type="button" class="tt-quiet" @click="cancelRdapPrivacy">not now</button>
                  </div>
                </div>
              </template>
            </div>
          </section>

          <section v-else-if="!isChecking && !filtersActive && totalResults > 0" class="none-free">
            <p class="none-free-title tt-say">nothing looks free for “{{ requested.label }}” in these endings.</p>
            <p class="none-free-body">Try a variation, or add more endings above.</p>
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

          <!-- Unsure -->
          <section v-if="lists.unclear.length" class="group unsure" aria-labelledby="group-unclear">
            <header class="group-head">
              <h3 id="group-unclear" class="group-title tt-say">unsure</h3>
              <span class="count">{{ lists.unclear.length }}</span>
              <span class="group-note">DNS alone can’t tell. Ask a registrar before counting on these.</span>
            </header>
            <!-- Rows land here after a transient RDAP failure, so they can retry.
                 The privacy prompt was already acknowledged by the first attempt. -->
            <div class="rows">
              <DomainResult
                v-for="result in lists.unclear"
                :key="result.domain"
                :result="result"
                :rdap-support-state="getRdapSupportState(result)"
                :show-rdap-action="canVerifyRdap(result)"
                :rdap-checking="isRdapPending(result.domain)"
                :can-save="true"
                :saved="isSaved(result.domain)"
                :highlighted="highlightedDomain === result.domain"
                @verify-rdap="handleVerifyRdap"
                @toggle-save="handleToggleSave"
              />
            </div>
          </section>

          <!-- Premium -->
          <section v-if="lists.premium.length" class="group premium" aria-labelledby="group-premium">
            <header class="group-head">
              <h3 id="group-premium" class="group-title tt-say">premium</h3>
              <span class="count">{{ lists.premium.length }}</span>
              <span class="group-note">Probably available, but priced above a normal registration.</span>
            </header>
            <div class="rows">
              <DomainResult
                v-for="result in lists.premium"
                :key="result.domain"
                :result="result"
                :rdap-support-state="getRdapSupportState(result)"
                :can-save="true"
                :saved="isSaved(result.domain)"
                :highlighted="highlightedDomain === result.domain"
                @toggle-save="handleToggleSave"
              />
            </div>
          </section>

          <!-- Taken -->
          <section v-if="lists.taken.length" class="group taken" aria-labelledby="group-taken">
            <header class="group-head">
              <h3 id="group-taken" class="group-title tt-say">taken</h3>
              <span class="count">{{ lists.taken.length }}</span>
              <span v-if="parkedCount" class="group-note">{{ parkedCount }} parked, maybe for sale</span>
              <button
                type="button"
                class="tt-quiet group-action"
                :aria-expanded="showTaken"
                aria-controls="taken-rows"
                @click="showTaken = !showTaken"
              >
                {{ showTaken ? 'hide' : 'show all' }}
              </button>
            </header>

            <button
              v-if="!showTaken"
              type="button"
              class="taken-peek"
              aria-controls="taken-rows"
              :aria-expanded="false"
              @click="showTaken = true"
            >
              <span
                v-for="result in lists.taken"
                :key="result.domain"
                class="mono"
                :class="getResultTone(result)"
              >{{ splitDomain(result.domain).tld }}</span>
            </button>

            <div v-else id="taken-rows" class="rows compact-rows">
              <DomainResult
                v-for="result in lists.taken"
                :key="result.domain"
                compact
                :result="result"
                :rdap-support-state="getRdapSupportState(result)"
                :can-save="getResultTone(result) === 'parked'"
                :saved="isSaved(result.domain)"
                :highlighted="highlightedDomain === result.domain"
                @toggle-save="handleToggleSave"
              />
            </div>
          </section>
        </section>

        <section v-else class="guide" aria-labelledby="guide-title">
          <h2 id="guide-title" class="tt-say">how to read the results</h2>
          <p class="guide-intro">
            Every ending waits in the dark, and the ones you can have light up as answers arrive.
            Click a tile to jump to that name.
          </p>
          <ul class="guide-list" role="list">
            <li v-for="item in guideItems" :key="item.tone" class="guide-item">
              <span class="guide-tile mono" :class="item.tone">{{ item.tld }}</span>
              <span class="guide-copy">
                <span class="tt-say guide-word">{{ TONE_LABELS[item.tone] }}</span>
                <span>{{ TONE_HINTS[item.tone] }}</span>
              </span>
            </li>
          </ul>
        </section>
      </main>

      <aside class="side-col">
        <SavedList :items="saved" @remove="removeSaved" @clear="clearSaved" />

        <section id="how-it-works" class="how" aria-labelledby="how-title">
          <h2 id="how-title" class="tt-say">how it works</h2>
          <ol>
            <li>
              <strong>Your browser asks, quietly.</strong>
              {{ providerNamesText }} are asked whether each name exists. Nothing passes through us.
            </li>
            <li>
              <strong>No record usually means free.</strong>
              A name nobody registered has no DNS records. DNS can’t prove it, so tiptil says “likely free” and checks twice.
            </li>
            <li>
              <strong>Confirming is your call.</strong>
              A registry lookup (RDAP) is more certain, but it tells the registry the exact name, so tiptil asks first.
            </li>
          </ol>
        </section>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useDomainCheck, CheckStage, DomainAvailabilityStatus } from '~/composables/useDomainCheck'
import { useShortlist } from '~/composables/useShortlist'
import { canRequestRdapVerification, getRdapRootTld, getRdapSupportForRootTlds, type DomainResult, type RdapSupport } from '~/composables/domain'
import { ACTIVE_DOH_PROVIDER_KEYS, PROVIDERS } from '~/config/appConfig'
import {
  TONE_HINTS,
  TONE_LABELS,
  compareTlds,
  getDomainTld,
  getResultAction,
  getResultTone,
  getTldGroupKey,
  splitDomain,
  type BoardEntry,
  type BoardTone,
  type ResultTone,
  type TldGroupKey,
} from '~/utils/resultPresentation'
import type DomainForm from '~/components/DomainForm.vue'

const { checkDomains, verifyDomainWithRdap, groupedResults, progress, isChecking, cancelCheck } = useDomainCheck()
const { saved, recent, isSaved, toggleSaved, removeSaved, clearSaved, syncSaved, addRecent, clearRecent } = useShortlist()
const results = groupedResults
const wasCancelled = ref(false)
type TldFilter = 'all' | TldGroupKey
type RdapIntent = { type: 'single' | 'batch', domains: string[] }

const formRef = ref<InstanceType<typeof DomainForm> | null>(null)
const requested = ref<{ label: string, tlds: string[] } | null>(null)
const checkError = ref('')
const resultSearch = ref('')
const tldFilter = ref<TldFilter>('all')
const showTaken = ref(false)
const highlightedDomain = ref('')
let highlightTimer: ReturnType<typeof setTimeout> | undefined
const rdapPendingDomains = ref<Set<string>>(new Set())
const rdapPrivacyAcknowledged = ref(false)
const pendingRdapIntent = ref<RdapIntent | null>(null)
const isRdapBatchChecking = ref(false)
const rdapSupportByRootTld = ref<Record<string, RdapSupport>>({})
const rdapSupportLoading = ref(false)
let rdapSupportRequestId = 0
const RDAP_BATCH_CONCURRENCY = 2
const RDAP_PRIVACY_ACK_KEY = 'tiptil:rdap-privacy-acknowledged'
const TOOLBAR_THRESHOLD = 24

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

const providerNamesText = joinNames(ACTIVE_DOH_PROVIDER_KEYS.map(key => PROVIDERS[key].name))

const guideItems: Array<{ tone: ResultTone, tld: string }> = [
  { tone: 'free', tld: '.store' },
  { tone: 'confirmed', tld: '.studio' },
  { tone: 'unclear', tld: '.dev' },
  { tone: 'premium', tld: '.shop' },
  { tone: 'parked', tld: '.app' },
  { tone: 'taken', tld: '.com' },
]

const THEME_KEY = 'tiptil:theme'
const MAX_TRAIL_STEPS = 36
const isLight = ref(false)

// Night is the default; "first light" is remembered per device. The head
// script in nuxt.config applies it before paint, this keeps the toggle in sync.
const toggleTheme = () => {
  isLight.value = !isLight.value
  document.documentElement.classList.toggle('light', isLight.value)
  try {
    localStorage.setItem(THEME_KEY, isLight.value ? 'light' : 'night')
  } catch {
    // The choice just won't persist.
  }
}

onMounted(() => {
  isLight.value = document.documentElement.classList.contains('light')
  try {
    rdapPrivacyAcknowledged.value = localStorage.getItem(RDAP_PRIVACY_ACK_KEY) === '1'
  } catch {
    rdapPrivacyAcknowledged.value = false
  }
})

onUnmounted(() => {
  clearTimeout(highlightTimer)
})

watch(() => progress.value.stage, (newStage) => {
  if (newStage === CheckStage.CANCELLED) {
    wasCancelled.value = true
  }
})

watch(() => isChecking.value, (newValue) => {
  if (newValue === true) {
    wasCancelled.value = false
  }
})

const allResults = computed<DomainResult[]>(() => [
  ...results.value.available,
  ...results.value.premium,
  ...results.value.notAvailable,
  ...results.value.other,
])

const resultByDomain = computed(() => new Map(allResults.value.map(result => [result.domain, result])))

// Keep saved rows in step with fresh checks (e.g. a saved name that RDAP
// later finds registered).
watch(allResults, list => {
  list.forEach(result => syncSaved(result.domain, getResultTone(result), getResultAction(result).href))
})

const resultRootTlds = computed(() =>
  Array.from(new Set(
    allResults.value
      .map(result => getRdapRootTld(result.domain))
      .filter((rootTld): rootTld is string => Boolean(rootTld))
  )).sort()
)

const resultRootTldKey = computed(() => resultRootTlds.value.join(','))

watch(resultRootTldKey, async (rootTldKey) => {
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
    Object.entries(supportByRootTld).filter(([, support]) => !support.retryable)
  )
  rdapSupportByRootTld.value = {
    ...rdapSupportByRootTld.value,
    ...definitiveSupport,
  }
  rdapSupportLoading.value = false
})

const totalResults = computed(() => allResults.value.length)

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

const progressTotal = computed(() => boardEntries.value.length)
const progressDone = computed(() => boardEntries.value.filter(entry => entry.tone !== 'pending' && entry.tone !== 'skipped').length)
const skippedCount = computed(() => boardEntries.value.filter(entry => entry.tone === 'skipped').length)

// Footsteps for the progress trail; long scans share one step between
// several endings so the trail stays a walk, not a wall.
const trailSteps = computed(() => {
  const total = progressTotal.value
  const count = Math.min(total, MAX_TRAIL_STEPS)
  const walked = total ? Math.floor((progressDone.value / total) * count) : 0

  return Array.from({ length: count }, (_, index) => ({
    index,
    on: index < walked,
    latest: isChecking.value && index === walked - 1,
  }))
})

// The worker's provider-health flag stays down for the rest of a run after a
// single failure, so one slow name would label a resolver as down. Warn only
// when a resolver failed for a large share of the names actually checked.
const failedProviders = computed(() => {
  const checked = allResults.value.filter(result => result.providerStatuses?.length)
  if (checked.length < 3) return []

  const failures = new Map<string, number>()
  checked.forEach(result => result.providerStatuses?.forEach(provider => {
    if (!provider.ok) failures.set(provider.name, (failures.get(provider.name) ?? 0) + 1)
  }))

  return Array.from(failures)
    .filter(([, count]) => count / checked.length >= 0.5)
    .map(([name]) => name)
})

const matchesTldFilter = (result: DomainResult, filter: TldFilter) => {
  if (filter === 'all') return true
  return getTldGroupKey(getDomainTld(result.domain)) === filter
}

const filteredResults = computed(() => {
  const query = resultSearch.value.trim().toLowerCase()
  const tldQuery = query.startsWith('.') ? query : `.${query}`

  return allResults.value
    .filter(result => {
      const matchesSearch = !query ||
        result.domain.toLowerCase().includes(query) ||
        getDomainTld(result.domain).startsWith(tldQuery)

      return matchesSearch && matchesTldFilter(result, tldFilter.value)
    })
    .sort((a, b) => compareTlds(getDomainTld(a.domain), getDomainTld(b.domain)))
})

const filteredResultsCount = computed(() => filteredResults.value.length)

const filteredGroups = computed(() => ({
  available: filteredResults.value.filter(result => result.status === DomainAvailabilityStatus.AVAILABLE),
  premium: filteredResults.value.filter(result => result.status === DomainAvailabilityStatus.PREMIUM),
  notAvailable: filteredResults.value.filter(result => result.status === DomainAvailabilityStatus.REGISTERED),
  other: filteredResults.value.filter(result =>
    result.status === DomainAvailabilityStatus.INDETERMINATE ||
    result.status === DomainAvailabilityStatus.ERROR
  ),
}))

const lists = computed(() => ({
  free: filteredGroups.value.available,
  unclear: filteredGroups.value.other,
  premium: filteredGroups.value.premium,
  taken: filteredGroups.value.notAvailable,
}))

const counts = computed(() => ({
  free: results.value.available.length,
  unclear: results.value.other.length,
  premium: results.value.premium.length,
  taken: results.value.notAvailable.length,
}))

const parkedCount = computed(() => lists.value.taken.filter(result => getResultTone(result) === 'parked').length)

const variations = computed(() => {
  const label = requested.value?.label ?? ''
  return [`get${label}`, `${label}hq`, `${label}app`, `try${label}`, `${label}-co`]
    .filter(candidate => candidate.length <= 63)
})

const showToolbar = computed(() => boardEntries.value.length > TOOLBAR_THRESHOLD)

const getResultRootTld = (result: DomainResult) => getRdapRootTld(result.domain)

const getRdapSupport = (result: DomainResult) => {
  const rootTld = getResultRootTld(result)
  return rootTld ? rdapSupportByRootTld.value[rootTld] : undefined
}

const isRdapSupported = (result: DomainResult) =>
  getRdapSupport(result)?.supported === true

const getRdapSupportState = (result: DomainResult) => {
  const support = getRdapSupport(result)

  if (support?.supported === true) return 'supported'
  if (support?.supported === false) return 'unsupported'
  if (result.status === DomainAvailabilityStatus.AVAILABLE && rdapSupportLoading.value) return 'checking'

  return 'unknown'
}

const rdapCandidateResults = computed(() =>
  filteredGroups.value.available.filter(result =>
    !result.rdapVerification &&
    isRdapSupported(result)
  )
)

const rdapUnsupportedCandidateCount = computed(() =>
  filteredGroups.value.available.filter(result => {
    const support = getRdapSupport(result)
    return !result.rdapVerification && support && !support.supported
  }).length
)

const pendingRdapDomainCount = computed(() => pendingRdapIntent.value?.domains.length ?? 0)

const rdapGroupActionLabel = computed(() => {
  if (isRdapBatchChecking.value) return 'asking registries…'
  return `confirm all ${rdapCandidateResults.value.length} with registries`
})

const countTldGroup = (filter: TldFilter) =>
  allResults.value.filter(result => matchesTldFilter(result, filter)).length

const tldFilterOptions = computed<Array<{ value: TldFilter, label: string, count: number }>>(() => {
  const options: Array<{ value: TldFilter, label: string, count: number }> = [
    { value: 'all', label: 'all', count: totalResults.value },
    { value: 'popular', label: 'popular', count: countTldGroup('popular') },
    { value: 'country', label: 'country', count: countTldGroup('country') },
    { value: 'modern', label: 'modern', count: countTldGroup('modern') },
  ]
  return options.filter(option => option.value === 'all' || option.count > 0 || tldFilter.value === option.value)
})

const filtersActive = computed(() =>
  resultSearch.value.trim().length > 0 ||
  tldFilter.value !== 'all'
)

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

  const tone = getResultTone(result)
  if (tone === 'taken' || tone === 'parked') {
    showTaken.value = true
  }

  await nextTick()
  const element = document.getElementById(`result-${domain}`)
  if (!element) return

  element.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  element.focus({ preventScroll: true })
  highlightedDomain.value = domain
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => { highlightedDomain.value = '' }, 1800)
}

const handleToggleSave = (domain: string) => {
  const result = resultByDomain.value.get(domain)
  if (!result) return
  toggleSaved({ domain, tone: getResultTone(result), href: getResultAction(result).href })
}

const canVerifyRdap = (result: DomainResult) =>
  !isChecking.value &&
  canRequestRdapVerification(result) &&
  isRdapSupported(result)

const isRdapPending = (domain: string) => rdapPendingDomains.value.has(domain)

const isRdapPrivacyPromptFor = (domain: string) =>
  pendingRdapIntent.value?.type === 'single' &&
  pendingRdapIntent.value.domains.includes(domain)

const setRdapPending = (domain: string, pending: boolean) => {
  const nextPendingDomains = new Set(rdapPendingDomains.value)

  if (pending) {
    nextPendingDomains.add(domain)
  } else {
    nextPendingDomains.delete(domain)
  }

  rdapPendingDomains.value = nextPendingDomains
}

const runRdapIntent = async (intent: RdapIntent) => {
  const queue = Array.from(new Set(intent.domains))
    .filter(domain => {
      const result = allResults.value.find(candidate => candidate.domain === domain)
      return result && canVerifyRdap(result) && !isRdapPending(domain)
    })

  if (queue.length === 0) return

  if (intent.type === 'batch') {
    isRdapBatchChecking.value = true
  }

  try {
    const workerCount = Math.min(RDAP_BATCH_CONCURRENCY, queue.length)
    const workers = Array.from({ length: workerCount }, async () => {
      while (queue.length > 0) {
        const domain = queue.shift()
        if (!domain) return

        setRdapPending(domain, true)

        try {
          await verifyDomainWithRdap(domain)
        } catch (error) {
          console.error(`[RDAP] Verification failed for ${domain}:`, error)
        } finally {
          setRdapPending(domain, false)
        }
      }
    })

    await Promise.all(workers)
  } finally {
    if (intent.type === 'batch') {
      isRdapBatchChecking.value = false
    }
  }
}

const requestRdapVerification = (intent: RdapIntent) => {
  if (intent.domains.length === 0) return

  if (!rdapPrivacyAcknowledged.value) {
    pendingRdapIntent.value = intent
    return
  }

  void runRdapIntent(intent)
}

const handleVerifyRdap = (domain: string) => {
  const result = allResults.value.find(candidate => candidate.domain === domain)
  if (!result || !canVerifyRdap(result)) return

  requestRdapVerification({ type: 'single', domains: [domain] })
}

const handleVerifyAllRdap = () => {
  requestRdapVerification({
    type: 'batch',
    domains: rdapCandidateResults.value.map(result => result.domain)
  })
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
}

const runCheck = async (label: string, tlds: string[]) => {
  checkError.value = ''
  pendingRdapIntent.value = null
  rdapPendingDomains.value = new Set()
  isRdapBatchChecking.value = false

  try {
    await checkDomains(label, tlds)
  } catch (error) {
    checkError.value = error instanceof Error ? error.message : String(error)
  }
}

const handleSubmit = async (data: { domain: string, tlds: string[] }) => {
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
</script>

<style scoped>
.page {
  width: min(100% - 48px, 1180px);
  margin: 0 auto;
  padding-bottom: 80px;
}

/* Top bar */
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 26px 0 18px;
}

.brand {
  display: block;
  color: var(--tt-ink);
  text-decoration: none;
}

.brand-mark {
  width: 86px;
}

.topnav {
  display: flex;
  gap: 22px;
  align-items: center;
}

.topnav-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 0;
  border: 0;
  color: var(--tt-mute);
  background: none;
  font: inherit;
  font-size: 0.875rem;
  text-decoration: none;
  cursor: pointer;
  transition: color 160ms ease;
}

.topnav-link:hover {
  color: var(--tt-ink);
}

.topnav-count {
  margin-left: 5px;
  color: var(--tt-lamp-text);
  font-variant-numeric: tabular-nums;
}

/* A small moon or sun: the toggle shows where it will take you. */
.theme-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--tt-lamp);
  box-shadow: 0 0 6px var(--tt-lamp-halo);
}

:global(.light) .theme-dot {
  background: transparent;
  box-shadow: inset -3px -1px 0 0 var(--tt-ink);
}

/* Layout */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 72px;
  align-items: start;
  padding-top: 44px;
}

.main-col {
  min-width: 0;
}

.side-col {
  position: sticky;
  top: 28px;
  display: grid;
  gap: 44px;
  padding-top: 8px;
}

/* Intro: the one whisper at full size. */
.intro h1 {
  margin: 0;
  font-size: clamp(2.6rem, 5.4vw, 3.9rem);
  line-height: 1.02;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.lede {
  max-width: 48ch;
  margin: 16px 0 34px;
  color: var(--tt-mute);
  font-size: 1.05rem;
  line-height: 1.6;
}

/* Results */
.results {
  margin-top: 60px;
}

.results-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 24px;
  align-items: baseline;
  justify-content: space-between;
}

.results-head h2 {
  margin: 0;
  color: var(--tt-mute);
  font-size: 0.95rem;
  font-weight: 300;
}

.results-label {
  margin-left: 4px;
  color: var(--tt-ink);
  font-size: 1.15rem;
  font-weight: 400;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 0;
  color: var(--tt-mute);
  font-size: 1.1rem;
}

.sum b {
  font-size: 0.85rem;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.sum.free { color: var(--tt-lamp-text); }
.sum.unsure { color: var(--tt-unsure); }
.sum.premium { color: var(--tt-premium); }

/* Footsteps, alternating left and right. */
.trail {
  display: flex;
  gap: 14px;
  align-items: center;
  min-height: 26px;
  margin-top: 14px;
  color: var(--tt-faint);
  font-size: 0.8rem;
}

.steps {
  display: flex;
  gap: 5px;
  align-items: center;
}

.steps i {
  width: 4px;
  height: 7px;
  border-radius: 50%;
  background: var(--tt-line);
  transition: background-color 300ms ease, box-shadow 300ms ease;
}

.steps i:nth-child(odd) { transform: translateY(-3px) rotate(-14deg); }
.steps i:nth-child(even) { transform: translateY(3px) rotate(14deg); }

.steps i.on {
  background: var(--tt-mute);
}

.steps i.latest {
  background: var(--tt-lamp);
  box-shadow: 0 0 6px var(--tt-lamp-halo);
}

.trail-text {
  font-variant-numeric: tabular-nums;
}

.notice {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
  padding: 12px 16px;
  border-radius: var(--tt-radius-sm);
  color: var(--tt-mute);
  background: var(--tt-wall);
  box-shadow: inset 0 0 0 1px var(--tt-line);
  font-size: 0.875rem;
}

.notice p {
  margin: 0;
}

.notice strong {
  color: var(--tt-ink);
}

.notice .tt-say {
  color: var(--tt-ink);
  font-size: 1.05rem;
}

.notice.warn {
  background: var(--tt-unsure-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tt-unsure) 35%, transparent);
}

.notice.danger {
  box-shadow: inset 0 0 0 1px var(--tt-danger);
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

.results-board {
  margin-top: 18px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  margin-top: 28px;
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
  stroke: var(--tt-faint);
  stroke-width: 1.5;
  stroke-linecap: round;
  transform: translateY(-50%);
}

.toolbar-filter input {
  width: 100%;
  height: 38px;
  padding: 0 12px 0 34px;
  border: 0;
  border-radius: var(--tt-radius-sm);
  color: var(--tt-ink);
  background: var(--tt-wall);
  font-size: 0.875rem;
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.toolbar-filter input::placeholder {
  color: var(--tt-faint);
}

.toolbar-filter input:focus {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

.segmented {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.segmented button {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 30px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  color: var(--tt-mute);
  background: none;
  font: inherit;
  font-size: 0.8125rem;
  cursor: pointer;
}

.segmented button span {
  color: var(--tt-faint);
  font-variant-numeric: tabular-nums;
}

.segmented button[aria-pressed="true"] {
  color: var(--tt-ink);
  background: var(--tt-raised);
}

.empty-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  margin: 24px 0 0;
  color: var(--tt-mute);
}

/* Groups */
.group {
  margin-top: 48px;
}

.group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: baseline;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--tt-line);
}

.group-title {
  margin: 0;
  color: var(--tt-ink);
  font-size: 1.7rem;
  line-height: 1;
}

.group.free .group-title { color: var(--tt-lamp-text); }
.group.unsure .group-title { color: var(--tt-unsure); }
.group.premium .group-title { color: var(--tt-premium); }
.group.taken .group-title { color: var(--tt-mute); }

.count {
  color: var(--tt-faint);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}

.group-note {
  flex: 1 1 260px;
  color: var(--tt-faint);
  font-size: 0.8125rem;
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
  gap: 4px 14px;
  width: 100%;
  margin-top: 14px;
  padding: 0;
  border: 0;
  color: var(--tt-faint);
  background: none;
  font-size: 0.85rem;
  line-height: 2;
  text-align: left;
  cursor: pointer;
}

.taken-peek:hover {
  color: var(--tt-mute);
}

.taken-peek span.parked {
  color: var(--tt-parked);
}

/* RDAP consent */
.consent {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px 24px;
  align-items: center;
  margin: 14px 0;
  padding: 16px 18px;
  border-radius: var(--tt-radius);
  background: var(--tt-wall);
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.consent-row {
  margin: 0 0 14px 44px;
}

.consent-title {
  margin: 0;
  color: var(--tt-ink);
  font-size: 1.2rem;
}

.consent-body {
  max-width: 62ch;
  margin: 4px 0 0;
  color: var(--tt-mute);
  font-size: 0.84rem;
  line-height: 1.55;
}

.consent-actions {
  display: flex;
  gap: 16px;
  align-items: center;
}

/* No free names */
.none-free {
  margin-top: 44px;
  padding: 22px 24px;
  border-radius: var(--tt-radius);
  background: var(--tt-wall);
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.none-free-title {
  margin: 0;
  color: var(--tt-ink);
  font-size: 1.35rem;
}

.none-free-body {
  margin: 6px 0 0;
  color: var(--tt-mute);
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
  padding: 0 13px;
  border: 0;
  border-radius: 999px;
  color: var(--tt-mute);
  background: var(--tt-recess);
  font-size: 0.85rem;
  cursor: pointer;
  transition: color 160ms ease;
}

.variation:hover {
  color: var(--tt-ink);
}

/* First-run guide */
.guide {
  margin-top: 60px;
}

.guide h2 {
  margin: 0;
  color: var(--tt-ink);
  font-size: 1.7rem;
}

.guide-intro {
  max-width: 58ch;
  margin: 8px 0 0;
  color: var(--tt-mute);
  font-size: 0.9rem;
}

.guide-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 18px 28px;
  margin: 26px 0 0;
  padding: 0;
  list-style: none;
}

.guide-item {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.guide-tile {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  width: 92px;
  height: 40px;
  padding: 0 12px;
  border-radius: 12px;
  color: var(--tt-faint);
  background: var(--tt-recess);
  font-size: 0.85rem;
  font-weight: 300;
}

.guide-tile.free,
.guide-tile.confirmed {
  color: var(--tt-lit-ink);
  background: linear-gradient(180deg, var(--tt-lit-top), var(--tt-lit-bottom));
  font-weight: 450;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--tt-lamp) 60%, transparent), 0 0 22px var(--tt-lamp-halo);
}

.guide-tile.unclear {
  color: var(--tt-unsure);
  background: var(--tt-unsure-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tt-unsure) 35%, transparent);
}

.guide-tile.premium {
  color: var(--tt-premium);
  background: var(--tt-premium-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tt-premium) 35%, transparent);
}

.guide-tile.parked {
  justify-content: space-between;
}

.guide-tile.parked::after {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tt-parked);
}

.guide-copy {
  display: grid;
  gap: 1px;
  color: var(--tt-mute);
  font-size: 0.84rem;
  line-height: 1.45;
}

.guide-word {
  color: var(--tt-ink);
  font-size: 1.1rem;
}

/* How it works */
.how h2 {
  margin: 0;
  font-size: 1.45rem;
  line-height: 1.2;
}

.how ol {
  display: grid;
  gap: 16px;
  margin: 14px 0 0;
  padding: 0;
  color: var(--tt-mute);
  font-size: 0.84rem;
  line-height: 1.55;
  list-style: none;
}

.how strong {
  display: block;
  color: var(--tt-ink);
  font-weight: 450;
}

@media (max-width: 1020px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 56px;
    padding-top: 32px;
  }

  .side-col {
    position: static;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 40px;
  }
}

@media (max-width: 640px) {
  .page {
    width: min(100% - 32px, 1180px);
  }

  .topbar {
    padding: 20px 0 8px;
  }

  .brand-mark {
    width: 74px;
  }

  .topnav {
    gap: 16px;
  }

  .topnav-link:first-child {
    display: none;
  }

  .layout {
    padding-top: 22px;
  }

  .lede {
    margin-bottom: 24px;
    font-size: 0.98rem;
  }

  .results {
    margin-top: 44px;
  }

  .consent,
  .consent-row {
    grid-template-columns: 1fr;
    margin-left: 0;
  }

  .group-action {
    margin-left: 0;
  }
}
</style>

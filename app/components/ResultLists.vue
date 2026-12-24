<template>
  <!-- Free -->
  <section v-if="lists.free.length" class="group free" aria-labelledby="group-free">
    <header class="group-head">
      <h3 id="group-free" class="group-title tt-display">
        <span class="circled">free<CatalogMark tone="free" :variant="2" still class="title-loop" /></span>
      </h3>
      <span class="count">{{ lists.free.length }}</span>
      <span class="group-note">{{ freeNote }}</span>
      <Button v-if="askAllIn === 'free'" class="tt-link group-action" :disabled="askAllBusy" @click="askAll">
        <span v-if="isBatchRunning" class="tt-spinner" aria-hidden="true"></span>
        {{ askAllLabel }}
      </Button>
    </header>

    <PageNotice v-if="notice" tone="warn" class="registry-notice">
      <strong>{{ notice.title }}</strong> {{ notice.body }}
    </PageNotice>

    <div class="rows">
      <ResultRow v-for="result in lists.free" :key="result.domain" v-bind="rowProps(result)" can-save />
    </div>
  </section>

  <!-- Unsure: split by cause, since each cause has a different next step. -->
  <section v-if="lists.unclear.length" class="group unsure" aria-labelledby="group-unclear">
    <header class="group-head">
      <h3 id="group-unclear" class="group-title tt-display">unsure</h3>
      <span class="count">{{ lists.unclear.length }}</span>
      <Button v-if="askAllIn === 'unclear'" class="tt-link group-action" :disabled="askAllBusy" @click="askAll">
        <span v-if="isBatchRunning" class="tt-spinner" aria-hidden="true"></span>
        {{ askAllLabel }}
      </Button>
    </header>

    <PageNotice v-if="notice && !lists.free.length" tone="warn" class="registry-notice">
      <strong>{{ notice.title }}</strong> {{ notice.body }}
    </PageNotice>

    <div v-for="part in unsureParts" :key="part.cause" class="subgroup">
      <div class="subhead">
        <h4 class="subhead-title">{{ part.title }}</h4>
        <span class="subhead-count">{{ part.results.length }}</span>
        <p class="subhead-note">{{ part.note }}</p>
        <Button v-if="part.cause === 'no-answer'" class="tt-link" :disabled="isChecking" @click="rerun()">
          check these again
        </Button>
      </div>
      <div class="rows">
        <ResultRow v-for="result in part.results" :key="result.domain" v-bind="rowProps(result)" can-save />
      </div>
    </div>
  </section>

  <!-- Taken: closed at first, with only the endings on show. -->
  <Collapsible v-if="lists.taken.length" v-model:open="isTakenOpen">
    <template #render="{ props: root }">
      <section v-bind="root" class="group taken" aria-labelledby="group-taken">
        <header class="group-head">
          <h3 id="group-taken" class="group-title tt-display">taken</h3>
          <span class="count">{{ lists.taken.length }}</span>
          <span class="group-note">{{ takenNote }}</span>
          <CollapsibleTrigger
            class="tt-link group-action"
            :aria-label="isTakenOpen ? 'hide taken domains' : 'show all taken domains'"
          >
            {{ isTakenOpen ? 'hide' : 'show all' }}
          </CollapsibleTrigger>
        </header>

        <!-- The same step with a larger target. The trigger above is the one that is announced. -->
        <div v-if="!isTakenOpen" class="taken-peek" aria-hidden="true" @click="isTakenOpen = true">
          <template v-for="part in takenParts" :key="part.tone">
            <span v-if="part.tone !== 'taken' || takenParts.length > 1" class="peek-label">{{ part.title }}</span>
            <span v-for="result in part.results" :key="result.domain" class="mono" :class="part.tone">{{
              splitDomain(result.domain).tld
            }}</span>
          </template>
        </div>

        <CollapsiblePanel>
          <div v-for="part in takenParts" :key="part.tone" class="subgroup">
            <div v-if="part.tone !== 'taken' || takenParts.length > 1" class="subhead">
              <h4 class="subhead-title">{{ part.title }}</h4>
              <span class="subhead-count">{{ part.results.length }}</span>
              <p v-if="part.note" class="subhead-note">{{ part.note }}</p>
            </div>
            <div class="rows">
              <ResultRow
                v-for="result in part.results"
                :key="result.domain"
                v-bind="rowProps(result)"
                :compact="part.tone !== 'expiring' && part.tone !== 'forsale'"
                :can-save="part.tone !== 'taken' && part.tone !== 'reserved'"
              />
            </div>
          </div>
        </CollapsiblePanel>
      </section>
    </template>
  </Collapsible>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import type { SearchSession } from '~/composables/useSearchSession'
import { DNS_SERVICES } from '~/config/appConfig'
import { getResultTone, hasNoLookup, splitDomain } from '~/utils/resultPresentation'

const props = defineProps<{ session: SearchSession }>()

const { isChecking, codes, highlighted, askable, askAll, setSaved, rerun } = props.session
const { lists, unsureParts, takenParts, takenNote, isTakenOpen } = props.session.view
const { getSupportState, canAsk, isAsking, isBatchRunning, isSupportLoading, notice, request } = props.session.lookups
const { isSaved } = props.session.shortlist

const [firstProvider, secondProvider] = DNS_SERVICES

const ask = (domain: string) => request([domain])

const rowProps = (result: DomainResult) => ({
  result,
  code: codes.value.get(result.domain),
  registry: getSupportState(result),
  canAsk: canAsk(result),
  asking: isAsking(result.domain),
  saved: isSaved(result.domain),
  highlighted: highlighted.value === result.domain,
  ask,
  setSaved,
})

// A confirmed name can come from the unsure list, so what DNS said is claimed
// only for the others.
const freeNote = computed(() => {
  const { free } = lists.value
  const confirmed = free.filter(result => getResultTone(result) === 'confirmed').length
  const noLookup = free.filter(result => hasNoLookup(result, getSupportState(result))).length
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
  if (isSupportLoading.value) {
    parts.push('Finding out which registries offer a lookup…')
  } else {
    if (askable.value.free.length > 0) {
      parts.push('A domain that expired a short time ago can look the same, so ask the registry before you buy one.')
    }
    if (noLookup > 0) {
      parts.push(`For ${noLookup} of ${confirmed > 0 ? 'them' : 'these domains'}, the registry offers no lookup.`)
    }
  }
  return parts.join(' ')
})

// One action asks about every candidate. It sits in the first list on the page.
const askAllIn = computed(() => {
  if (askable.value.free.length + askable.value.unclear.length < 2) return null
  return lists.value.free.length ? 'free' : 'unclear'
})

const askAllBusy = computed(() => isChecking.value || isBatchRunning.value)

const askAllLabel = computed(() => {
  if (isBatchRunning.value) return 'asking the registries…'
  const { free, unclear } = askable.value
  return free.length && unclear.length
    ? `ask the registries about ${free.length} free and ${unclear.length} unsure`
    : `ask the registries about all ${free.length + unclear.length}`
})
</script>

<style scoped>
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

/* A jumped-to heading must not hide under the pinned strip. */
.group-title {
  scroll-margin-top: 72px;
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

.registry-notice {
  margin: 14px 0;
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

.taken-peek:hover {
  color: var(--tt-ink-2);
}

.taken-peek span:is(.expiring, .forsale, .parked) {
  color: var(--tt-biro);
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

@media (max-width: 640px) {
  .group-action {
    margin-left: 0;
  }
}
</style>

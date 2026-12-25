<template>
  <section v-if="lists.free.length" aria-labelledby="group-free">
    <header class="group-head">
      <h4 id="group-free" class="tt-caps free">{{ freeHeading }}</h4>
      <Button v-if="askAllIn === 'free'" class="tt-link" :disabled="askAllBusy" @click="askAll">
        <span v-if="isBatchRunning" class="tt-spinner" aria-hidden="true"></span>
        {{ askAllLabel }}
      </Button>
    </header>
    <div class="rows">
      <ResultRow v-for="result in lists.free" :key="result.domain" v-bind="rowProps(result)" can-save />
    </div>
  </section>

  <PageNotice v-if="notice" tone="warn" class="registry-notice">
    <strong>{{ notice.title }}</strong> {{ notice.body }}
  </PageNotice>

  <!-- Unsure: split by cause, since each cause has a different next step. -->
  <section v-for="part in unsureParts" :key="part.cause" :aria-labelledby="`group-${part.cause}`">
    <header class="group-head">
      <h4 :id="`group-${part.cause}`" class="tt-caps">unsure: {{ part.title }}</h4>
      <Button v-if="part.cause === 'no-answer'" class="tt-link" :disabled="isChecking" @click="rerun()">
        try these again
      </Button>
      <Button
        v-if="askAllIn === 'unclear' && part.cause === unsureParts[0]?.cause"
        class="tt-link"
        :disabled="askAllBusy"
        @click="askAll"
      >
        <span v-if="isBatchRunning" class="tt-spinner" aria-hidden="true"></span>
        {{ askAllLabel }}
      </Button>
    </header>
    <p class="group-note">{{ part.note }}</p>
    <div class="rows">
      <ResultRow v-for="result in part.results" :key="result.domain" v-bind="rowProps(result)" can-save />
    </div>
  </section>

  <!-- Taken: closed at first, with only the endings on show. -->
  <Collapsible v-if="lists.taken.length" v-model:open="isTakenOpen">
    <template #render="{ props: root }">
      <section v-bind="root" aria-labelledby="group-taken">
        <header class="group-head">
          <h4 id="group-taken" class="tt-caps">{{ lists.taken.length }} taken</h4>
          <span v-if="takenNote" class="taken-note">{{ takenNote }}</span>
          <CollapsibleTrigger
            class="tt-link"
            :aria-label="isTakenOpen ? 'hide taken domains' : 'show all taken domains'"
          >
            {{ isTakenOpen ? 'hide' : 'show all' }}
          </CollapsibleTrigger>
        </header>

        <!-- The same step with a larger target. The trigger above is the one that is announced. -->
        <div v-if="!isTakenOpen" class="taken-peek mono" aria-hidden="true" @click="isTakenOpen = true">
          <template v-for="part in takenParts" :key="part.tone">
            <span
              v-for="result in part.results"
              :key="result.domain"
              :class="{ worth: part.tone !== 'taken' && part.tone !== 'reserved' }"
              >{{ splitDomain(result.domain).tld }}</span
            >
          </template>
        </div>

        <CollapsiblePanel>
          <div v-for="part in takenParts" :key="part.tone" class="taken-part">
            <template v-if="part.tone !== 'taken' || takenParts.length > 1">
              <h5 class="tt-caps">{{ part.results.length }} {{ part.title }}</h5>
              <p v-if="part.note" class="group-note">{{ part.note }}</p>
            </template>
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
import type { PageSession } from '~/composables/useSearchSession'
import { getResultTone, splitDomain } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession }>()

const { isChecking, highlighted, askable, askAll, setSaved, rerun } = props.session
const { lists, unsureParts, takenParts, takenNote, isTakenOpen } = props.session.view
const { getSupportState, isAsking, isBatchRunning, notice } = props.session.lookups
const { isSaved } = props.session.shortlist

const rowProps = (result: DomainResult) => ({
  result,
  registry: getSupportState(result),
  asking: isAsking(result.domain),
  saved: isSaved(result.domain),
  highlighted: highlighted.value === result.domain,
  setSaved,
})

const freeHeading = computed(() => {
  const confirmed = lists.value.free.filter(result => getResultTone(result) === 'confirmed').length
  if (confirmed === 0) return 'likely free'
  return confirmed === lists.value.free.length ? 'confirmed free' : 'free'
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
    : `ask the registries about these ${free.length + unclear.length}`
})
</script>

<style scoped>
section + section {
  margin-top: 16px;
}

.group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0 24px;
  align-items: center;
  min-height: 32px;
}

.group-head h4,
.taken-part h5 {
  margin: 0;
  font-size: var(--ds-text-sm);
}

.group-head .free {
  color: var(--ds-pen);
}

.group-note {
  max-width: 78ch;
  margin: 0 0 4px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 430px), 1fr));
  gap: 0 34px;
  align-items: start;
}

.registry-notice {
  margin: 14px 0;
}

.taken-note {
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.taken-peek {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  color: var(--ds-ink-3);
  font-size: var(--ds-text-base);
  cursor: pointer;
}

.taken-peek span {
  text-decoration: line-through;
  text-decoration-color: var(--ds-pencil);
}

.taken-peek .worth {
  color: var(--ds-pen);
}

.taken-peek:hover {
  color: var(--ds-ink-2);
}

.taken-part {
  margin-top: 12px;
}
</style>

<template>
  <!-- What one name's row says, in full: each domain with what to do next. -->
  <section class="details" :class="{ two: sideBox }" :aria-label="`Results for ${label}`">
    <div class="main">
      <CheckNotices :session="session" />
      <ResultsToolbar v-if="total > TOOLBAR_THRESHOLD" :view="session.view" />
      <p v-if="isFiltered && visible.length === 0" class="empty">
        No results match this filter.
        <Button class="tt-link" @click="clearFilters">show all results</Button>
      </p>
      <p v-else-if="!lists.free.length && results.length" class="tt-caps empty">No free ending</p>

      <ResultLists :session="session" />

      <p class="ledger">
        {{ describeCheck(results) }}
        <Button class="tt-link" @click="openPanel({ name: 'how' })">how tiptil checks</Button>
        <Button v-if="canSuggest && !isMostlyTaken" class="tt-link" @click="suggest">
          suggest names like {{ label }}
        </Button>
      </p>
    </div>

    <div v-if="sideBox" class="side">
      <p class="side-title tt-display">{{ counts.free ? 'Most are taken.' : 'Nothing is free.' }}</p>
      <template v-if="sideBox === 'suggest'">
        <p>Get names close to {{ label }}, and others with the same feel. They become rows here.</p>
        <Button class="tt-btn tt-btn-ink side-go" @click="suggest">suggest names like {{ label }}</Button>
      </template>
      <template v-else>
        <p>Try the name with a word in front or behind.</p>
        <div class="variations">
          <Button
            v-for="name in getVariations(label)"
            :key="name"
            class="variation mono"
            :aria-label="`try ${name}`"
            @click="session.run(name)"
          >
            {{ name }}
          </Button>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { getVariations } from '~/utils/nameVariations'
import { openPanel } from '~/utils/panel'
import { describeCheck, getDomainTld } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession; label: string }>()

// A short list needs no filter.
const TOOLBAR_THRESHOLD = 24

const { results, total, isChecking, naming } = props.session
const { lists, counts, visible, isFiltered, clearFilters } = props.session.view
const { isAssistantReady } = props.session.settings

const isMostlyTaken = computed(() => results.value.length > 0 && counts.value.taken * 2 >= results.value.length)
const hasSuggestions = computed(() =>
  props.session.sheet.blocks.value.some(block => block.kind === 'ideas' && block.like === props.label),
)
const canSuggest = computed(() => isAssistantReady.value && !hasSuggestions.value && !naming.isBusy.value)

const sideBox = computed(() => {
  if (!isMostlyTaken.value || isChecking.value) return null
  if (!isAssistantReady.value) return 'variations'
  return canSuggest.value ? 'suggest' : null
})

const suggest = () =>
  naming.suggestLike(
    props.label,
    lists.value.free.map(result => getDomainTld(result.domain)),
  )
</script>

<style scoped>
.details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin: 0 0 16px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-note);
  background: var(--ds-surface-raised);
}

.details.two {
  grid-template-columns: minmax(0, 1fr) 360px;
}

.main,
.side {
  min-width: 0;
  padding: 14px 18px 16px;
}

.empty {
  margin: 0 0 12px;
}

.ledger {
  margin: 14px 0 0;
  padding-top: 10px;
  border-top: var(--ds-border-rule);
  color: var(--ds-ink-2);
  font-size: var(--ds-text-base);
}

.ledger .tt-link {
  margin-left: 12px;
}

.side {
  border-left: var(--ds-border-control);
}

.side p {
  margin: 8px 0 14px;
  color: var(--ds-ink-2);
}

.side .side-title {
  margin-top: 0;
  color: var(--ds-ink-1);
  font-size: var(--ds-text-3xl);
}

/* The name can be long. */
.side-go {
  max-width: 100%;
  padding-block: 10px;
  line-height: 1.15;
  white-space: normal;
  overflow-wrap: anywhere;
}

.variations {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline);
}

.variation {
  min-height: 36px;
  max-width: 100%;
  padding: 0 10px;
  border: 1.2px solid var(--ds-ink-1);
  border-radius: var(--ds-radius-chip);
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-sm);
  overflow-wrap: anywhere;
  cursor: pointer;
}

.variation:hover {
  box-shadow:
    inset 0 0 0 1.5px var(--ds-surface-raised),
    inset 0 0 0 2.5px var(--ds-ink-1);
}

@media (max-width: 1180px) {
  .details.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .side {
    border-top: var(--ds-border-control);
    border-left: 0;
  }
}

@media (max-width: 640px) {
  .main,
  .side {
    padding: 12px 14px 14px;
  }

  .variation {
    min-height: 44px;
  }
}
</style>

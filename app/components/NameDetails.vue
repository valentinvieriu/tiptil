<template>
  <!-- Under the open name: one domain in full, the endings without a column, and what the name needs next. -->
  <section v-if="session.form.endings.value.length" class="details" :aria-label="`Results for ${label}`">
    <CheckNotices :session="session" class="notices" />

    <DomainDetails v-if="shown" :key="label" :session="session" :result="shown" />

    <!-- An agent finds a control by any words of its label. So these labels share none with
         "Endings of lumen" above, or with the button "Country" in the panel. -->
    <div v-for="fold in folds" :id="`fold-${fold.key}`" :key="fold.key" class="part">
      <h3 class="part-title tt-caps">{{ fold.label }} <span>{{ fold.summary }}</span></h3>
      <Toolbar class="part-stamps" :aria-label="`More endings for ${label}, ${fold.tlds[0]} to ${fold.tlds.at(-1)}`">
        <NameStamp v-for="tld in fold.tlds" :key="tld" :session="session" :label="label" :tld="tld" />
      </Toolbar>
    </div>

    <div v-if="needsHelp" class="part">
      <p class="part-title">
        <strong class="tt-caps">{{ helpTitle }}</strong>
        {{
          isAssistantReady
            ? `Get names close to ${label}, and others with the same feel.`
            : 'Try the name with a word in front or behind.'
        }}
      </p>
      <div class="variations">
        <Button v-if="isAssistantReady" class="tt-btn side-go" @click="suggest">suggest names like {{ label }}</Button>
        <template v-else>
          <Button
            v-for="name in getVariations(label)"
            :key="name"
            class="variation mono"
            :aria-label="`try ${name}`"
            @click="session.run(name)"
          >
            {{ name }}
          </Button>
        </template>
      </div>
    </div>

    <footer v-if="openResults.length && !isOpenChecking" class="part ledger">
      <p><strong>{{ summarizeResults(openResults, skipped) }}.</strong> {{ describeCheck(openResults) }}</p>
      <div class="ledger-actions">
        <Button v-if="askableCount > 1 || isBatchRunning" class="tt-link" :disabled="isBusy" @click="askAll">
          <span v-if="isBatchRunning" class="tt-spinner" aria-hidden="true"></span>
          {{ askAllLabel }}
        </Button>
        <Button v-if="canSuggest && !needsHelp" class="tt-link" @click="suggest">suggest names like {{ label }}</Button>
        <Button class="tt-link" @click="openPanel({ name: 'how' })">how tiptil checks</Button>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { getVariations } from '~/utils/nameVariations'
import { openPanel } from '~/utils/panel'
import { countTones, groupResults, summarizeResults } from '~/utils/resultGroups'
import { describeCheck, getDomainTld } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession; label: string }>()

const { openResults, skipped, isOpenChecking, selected, settleSelection, askable, askAll, checks, naming } =
  props.session
const { isBatchRunning } = props.session.lookups
const { isAssistantReady } = props.session.settings

// --- The domain in full ---

watch([openResults, isOpenChecking], settleSelection, { immediate: true })
const shown = computed(() => checks.answers.get(selected.value))

// --- The endings that share a column ---

const folds = computed(() =>
  props.session.sheet.layout.value.folds.map(fold => {
    const { free, unsure, waiting, skipped } = countTones(fold.tlds.map(tld => checks.getTone(`${props.label}${tld}`)))
    const summary = waiting
      ? 'asking DNS…'
      : [
          free || !skipped ? `${free} free` : '',
          unsure ? `${unsure} unsure` : '',
          skipped ? `${skipped} not checked` : '',
        ]
          .filter(Boolean)
          .join(', ')
    return { ...fold, summary }
  }),
)

// --- What the name needs next ---

const groups = computed(() => groupResults(openResults.value))
const isMostlyTaken = computed(() => !skipped.value && groups.value.taken.length * 2 > openResults.value.length)
const hasSuggestions = computed(() =>
  props.session.sheet.blocks.value.some(block => block.kind === 'ideas' && block.like === props.label),
)
const canSuggest = computed(
  () => isAssistantReady.value && !skipped.value && !hasSuggestions.value && !naming.isBusy.value,
)
const needsHelp = computed(
  () => isMostlyTaken.value && !isOpenChecking.value && (canSuggest.value || !isAssistantReady.value),
)
const helpTitle = computed(() => {
  if (groups.value.free.length) return 'Most are taken.'
  return groups.value.unclear.length ? 'Nothing is surely free.' : 'Nothing is free.'
})

const suggest = () =>
  naming.suggestLike(
    props.label,
    groups.value.free.map(result => getDomainTld(result.domain)),
  )

// --- All its registries at once ---

const askableCount = computed(() => askable.value.free.length + askable.value.unclear.length)
const isBusy = computed(() => isOpenChecking.value || isBatchRunning.value)
const askAllLabel = computed(() => {
  if (isBatchRunning.value) return 'asking the registries…'
  const { free, unclear } = askable.value
  if (free.length && unclear.length) return `ask the registries about ${free.length} free and ${unclear.length} unsure`
  // Not every registry offers a lookup, so it can be fewer than the name has.
  const [count, all, word] = free.length
    ? [free.length, groups.value.free.length, 'free']
    : [unclear.length, groups.value.unclear.length, 'unsure']
  return `ask the registries about ${count < all ? `${count} of the ${all}` : `all ${all}`} ${word}`
})
</script>

<style scoped>
.details {
  margin: 0 0 18px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-note);
  background: var(--ds-surface-raised);
}

.details:empty {
  display: none;
}

.notices {
  margin: 14px 20px 0;
}

.part {
  padding: 14px 20px 16px;
  border-top: var(--ds-border-rule);
}

.part-title {
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-base);
}

.part-title strong {
  margin-right: 8px;
  color: var(--ds-ink-1);
}

h3.part-title {
  color: var(--ds-ink-1);
  font-size: var(--ds-text-sm);
}

.part-title span {
  margin-left: 8px;
  color: var(--ds-ink-3);
}

.part-stamps {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(62px, 1fr));
  gap: 13px 12px;
  margin-top: 14px;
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
  margin-top: 10px;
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

.ledger {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 28px;
  align-items: baseline;
  justify-content: space-between;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.ledger p {
  margin: 0;
}

.ledger strong {
  color: var(--ds-ink-1);
}

.ledger-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
}

@media (max-width: 640px) {
  .notices {
    margin: 12px 14px 0;
  }

  .part {
    padding: 12px 14px 14px;
  }

  .part-stamps {
    grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
  }

  .variation,
  .ledger-actions .tt-link {
    min-height: 44px;
  }
}
</style>

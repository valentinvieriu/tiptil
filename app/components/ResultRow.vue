<template>
  <article
    :id="`result-${result.domain}`"
    class="result"
    :class="[tone, { compact, highlighted }]"
    :data-domain="result.domain"
    :data-status="tone"
    tabindex="-1"
  >
    <div class="result-row">
      <PageHint
        v-if="canSave"
        v-slot="{ props: trigger }"
        :text="saved ? 'Saved on this device' : 'Save this domain on this device'"
      >
        <Toggle
          v-bind="trigger"
          class="save"
          :pressed="saved"
          :aria-label="`Save ${result.domain}`"
          @pressed-change="pressed => setSaved(result.domain, pressed)"
        >
          <ToggleIcon>
            <svg viewBox="0 0 20 20">
              <path d="M10 2.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7z" />
            </svg>
          </ToggleIcon>
        </Toggle>
      </PageHint>

      <div class="ident">
        <p class="name mono">
          <span class="name-label">{{ parts.label }}</span><span class="name-tld">{{ parts.tld }}</span>
        </p>
        <!-- The heading of the list says it for the ordinary ones. -->
        <p v-if="asking || !routine || noRegistryLookup" class="state">
          <span v-if="tone !== 'free'" class="tone-word">{{ TONE_LABELS[tone] }}</span>
          <span v-if="asking" class="asking"
            ><span class="tt-spinner" aria-hidden="true"></span> asking the registry…</span
          >
          <!-- The sub-list's own note already explains these. -->
          <template v-else-if="compact && (tone === 'parked' || tone === 'reserved')"></template>
          <!-- The owner's words, kept apart from tiptil's by <bdi>. -->
          <span v-else-if="offer?.price" class="reason">The owner asks <bdi>{{ offer.price }}</bdi></span>
          <span v-else-if="noRegistryLookup">no registry lookup</span>
          <span v-else-if="!routine && tone !== 'confirmed'" class="reason">{{ reason }}</span>
        </p>
      </div>

      <div class="actions">
        <Button
          class="tt-link"
          :aria-expanded="isPanelOpen(details)"
          :aria-label="`why? ${result.domain}`"
          @click="togglePanel(details)"
          >why?</Button
        >

        <!-- Leaves tiptil, so it is the visitor's to press. An agent gets the address
                 from the get_results tool. -->
        <PageHint v-slot="{ props: trigger }" :text="action.opens">
          <Button v-bind="trigger" data-agent-hidden>
            <template #render="{ props: link }">
              <a
                v-bind="link"
                :href="action.href"
                :target="action.newTab ? '_blank' : undefined"
                :rel="action.rel"
                :class="ACTION_CLASS[action.emphasis]"
              >
                {{ action.label }}
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5h6.5V10M12.5 3.5L4 12" /></svg>
                <span class="visually-hidden">{{ result.domain }} ({{ action.opens }})</span>
              </a>
            </template>
          </Button>
        </PageHint>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import { isPanelOpen, togglePanel, type PanelView } from '~/utils/panel'
import {
  TONE_LABELS,
  describeResult,
  getForSaleOffer,
  getResultAction,
  getResultTone,
  hasNoLookup,
  isRoutineResult,
  splitDomain,
  type RdapSupportState,
} from '~/utils/resultPresentation'

const props = defineProps<{
  result: DomainResult
  // Whether the registry of this ending offers a lookup.
  registry: RdapSupportState
  asking?: boolean
  saved?: boolean
  canSave?: boolean
  highlighted?: boolean
  compact?: boolean
  setSaved: (domain: string, saved: boolean) => void
}>()

// Rows stay quiet: the circled stamp and the blue ending carry a free name,
// so Register is a boxed outline and the search button keeps the only ink fill.
const ACTION_CLASS = {
  primary: 'tt-btn tt-btn-sm',
  secondary: 'tt-btn tt-btn-sm',
  quiet: 'tt-link',
} as const

const details = computed<PanelView>(() => ({ name: 'domain', domain: props.result.domain }))

const parts = computed(() => splitDomain(props.result.domain))
const tone = computed(() => getResultTone(props.result))
const reason = computed(() => describeResult(props.result, props.registry))
const routine = computed(() => isRoutineResult(props.result, props.registry))
// The same "no lookup" sentence would repeat on every such row; show a short
// tag instead and keep the full sentence behind "why?".
const noRegistryLookup = computed(() => tone.value === 'free' && hasNoLookup(props.result, props.registry))
const offer = computed(() => getForSaleOffer(props.result))
const action = computed(() => getResultAction(props.result))
</script>

<style scoped>
.result {
  --tone: var(--ds-ink-2);
  min-width: 0;
  border-bottom: var(--ds-border-rule);
  scroll-margin: 120px;
  transition:
    background-color 400ms ease,
    box-shadow 400ms ease;
}

.result:focus {
  outline: none;
}

.result:is(.free, .confirmed) {
  --tone: var(--ds-pen);
}

.result:is(.unclear, .error, .expiring, .forsale) {
  --tone: var(--ds-ink-1);
}

.result:is(.parked, .taken, .reserved) {
  --tone: var(--ds-ink-3);
}

/* The page points at this row: it is ringed in biro for a moment. */
.result.highlighted {
  border-radius: var(--ds-radius-chip);
  background: var(--ds-pen-soft);
  box-shadow: 0 0 0 2px var(--ds-pen);
}

.result-row {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  align-items: center;
  min-height: 46px;
  padding: 5px 0;
}

.save {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 32px;
  margin-left: -5px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-3);
  background: none;
  cursor: pointer;
}

.save:hover {
  color: var(--ds-pen);
}

.save svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linejoin: round;
}

/* Saved is a mark by your own hand, so it takes the biro. */
.save[data-pressed] {
  color: var(--ds-pen);
}

.save[data-pressed] svg {
  fill: currentColor;
}

.ident {
  flex: 1 1 150px;
  min-width: 0;
}

.name {
  margin: 0;
  font-size: var(--ds-text-lg);
  line-height: var(--ds-leading-snug);
  overflow-wrap: anywhere;
}

/* Every row shares the label; the ending is what differs, so it leads. */
.name-label {
  color: var(--ds-ink-2);
}

.name-tld {
  color: var(--ds-ink-1);
  font-weight: var(--ds-weight-semibold);
}

.result:is(.free, .confirmed) .name-tld {
  color: var(--ds-pen);
}

/* Only names you cannot simply register get the strike. */
.result:is(.taken, .parked, .forsale, .expiring, .reserved) .name-tld {
  text-decoration: line-through;
  text-decoration-color: var(--ds-pencil);
  text-decoration-thickness: 1.5px;
}

.compact .name {
  font-size: var(--ds-text-md);
}

.compact .name-tld {
  color: var(--ds-ink-2);
}

.state {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  align-items: baseline;
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}

.asking {
  display: inline-flex;
  gap: var(--ds-gap-field);
  align-items: center;
}

/* A price can be one long string from a stranger; it must not widen the page. */
.reason {
  min-width: 0;
  overflow-wrap: anywhere;
}

.tone-word {
  flex: none;
  color: var(--tone);
  font-family: var(--ds-font-display);
  font-size: var(--ds-text-xs);
  font-stretch: var(--ds-width-label);
  font-weight: var(--ds-weight-bold);
  letter-spacing: var(--ds-tracking-label);
  text-transform: uppercase;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: center;
  margin-left: auto;
}

/* Touch: a 44px hit area around the star and the caption links, drawn
   invisibly so nothing looks bigger. */
@media (pointer: coarse) {
  .save,
  .actions .tt-link {
    position: relative;
  }

  .save::after,
  .actions .tt-link::after {
    content: '';
    position: absolute;
    inset: 50% auto auto 50%;
    width: max(100%, 44px);
    height: 44px;
    transform: translate(-50%, -50%);
  }
}
</style>

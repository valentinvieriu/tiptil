<template>
  <Collapsible v-model:open="open">
    <template #render="{ props: root }">
      <article
        v-bind="root"
        :id="`result-${result.domain}`"
        class="result"
        :class="[tone, { compact, open, highlighted }]"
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
          <!-- Every row keeps the save column so names line up down the list. -->
          <span v-else class="save-slot" aria-hidden="true"></span>

          <span class="code">{{ code }}</span>

          <div class="ident">
            <p class="name mono">
              <span class="name-label">{{ parts.label }}</span><span class="name-tld">{{ parts.tld }}</span>
            </p>
            <p v-if="!(compact && routine)" class="state">
              <span class="tone-word">{{ TONE_LABELS[tone] }}</span>
              <!-- The sub-list's own note already explains these. -->
              <template v-if="compact && (tone === 'parked' || tone === 'reserved')"></template>
              <!-- The owner's words, kept apart from tiptil's by <bdi>. -->
              <span v-else-if="offer?.price" class="reason">The owner asks <bdi>{{ offer.price }}</bdi></span>
              <span v-else-if="noRegistryLookup" class="tag">no registry lookup</span>
              <span v-else-if="!routine" class="reason">{{ reason }}</span>
            </p>
          </div>

          <div class="actions">
            <PageHint
              v-if="canAsk"
              v-slot="{ props: trigger }"
              text="Your browser sends this domain to the registry (RDAP)."
            >
              <!-- Stays pressed until the answer is in, unless the visitor must agree first. -->
              <Button
                v-bind="trigger"
                class="tt-link rdap"
                :disabled="asking"
                focusable-when-disabled
                :aria-label="`${askLabel}: ${result.domain}`"
                @click="ask(result.domain)"
              >
                <span v-if="asking" class="tt-spinner" aria-hidden="true"></span>
                {{ askLabel }}
              </Button>
            </PageHint>

            <CollapsibleTrigger class="tt-link" :aria-label="`why? ${result.domain}`">why?</CollapsibleTrigger>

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
                    class="action"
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

        <CollapsiblePanel class="evidence">
          <p class="meaning">{{ meaning }}</p>

          <dl class="facts">
            <div v-for="fact in facts" :key="fact.term" class="fact">
              <dt>{{ fact.term }}</dt>
              <dd :class="fact.emphasis">{{ fact.detail }}</dd>
            </div>
          </dl>

          <Collapsible v-if="log.length" class="log">
            <CollapsibleTrigger class="log-toggle">
              technical log
              <span>{{ log.length }} steps</span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <ol>
                <li v-for="(line, index) in log" :key="index" :class="{ sub: line.sub }">{{ line.text }}</li>
              </ol>
            </CollapsiblePanel>
          </Collapsible>
        </CollapsiblePanel>
      </article>
    </template>
  </Collapsible>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import {
  TONE_LABELS,
  describeResult,
  formatReasonLog,
  getEvidenceFacts,
  getForSaleOffer,
  getResultAction,
  getResultMeaning,
  getResultTone,
  hasNoLookup,
  isRoutineResult,
  splitDomain,
  type RdapSupportState,
} from '~/utils/resultPresentation'

const props = defineProps<{
  result: DomainResult
  // Catalog code, such as "A-02": group letter and number.
  code?: string
  // Whether the registry of this ending offers a lookup.
  registry: RdapSupportState
  canAsk?: boolean
  asking?: boolean
  saved?: boolean
  canSave?: boolean
  highlighted?: boolean
  compact?: boolean
  // Resolves when the registry has answered.
  ask: (domain: string) => Promise<void>
  setSaved: (domain: string, saved: boolean) => void
}>()

// Rows stay quiet: the circled stamp and the blue ending carry a free name,
// so Register is a boxed outline and the check button keeps the only ink fill.
const ACTION_CLASS = {
  primary: 'tt-btn tt-btn-sm register',
  secondary: 'tt-btn tt-btn-sm',
  quiet: 'tt-link',
} as const

const open = ref(false)

const parts = computed(() => splitDomain(props.result.domain))
const tone = computed(() => getResultTone(props.result))
const reason = computed(() => describeResult(props.result, props.registry))
const routine = computed(() => isRoutineResult(props.result, props.registry))
// The same "no lookup" sentence would repeat on every such row; show a short
// tag instead and keep the full sentence behind "why?".
const noRegistryLookup = computed(() => tone.value === 'free' && hasNoLookup(props.result, props.registry))
const meaning = computed(() => getResultMeaning(props.result, props.registry))
const offer = computed(() => getForSaleOffer(props.result))
const action = computed(() => getResultAction(props.result))
const facts = computed(() => getEvidenceFacts(props.result, props.registry))
const log = computed(() => formatReasonLog(props.result))

const askLabel = computed(() => {
  if (props.asking) return 'asking the registry…'
  return props.result.rdapVerification ? 'ask again' : 'ask the registry'
})
</script>

<style scoped>
.result {
  --tone: var(--tt-ink-2);
  position: relative;
  border-bottom: 1px solid var(--tt-hair);
  scroll-margin: 120px;
  transition:
    background-color 400ms ease,
    box-shadow 400ms ease;
}

.result:focus {
  outline: none;
}

.result.free,
.result.confirmed {
  --tone: var(--tt-biro);
}
.result.unclear,
.result.error,
.result.expiring,
.result.forsale {
  --tone: var(--tt-ink);
}
.result.parked,
.result.taken,
.result.reserved {
  --tone: var(--tt-ink-3);
}

/* Arriving from the catalog: the row is ringed in biro for a moment. */
.result.highlighted {
  border-radius: 4px;
  background: var(--tt-biro-wash);
  box-shadow: 0 0 0 2px var(--tt-biro);
}

.result-row {
  display: grid;
  grid-template-columns: 28px 48px minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  padding: 16px 4px 16px 0;
}

.save,
.save-slot {
  width: 28px;
  height: 28px;
}

.save {
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: var(--tt-ink-3);
  background: none;
  cursor: pointer;
  transition: color 140ms ease;
}

.save:hover {
  color: var(--tt-ink);
}

.save svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
}

/* Saved is a mark by your own hand, so it takes the biro. */
.save[data-pressed] {
  color: var(--tt-biro);
}

.save[data-pressed] svg {
  fill: currentColor;
}

.code {
  color: var(--tt-ink-3);
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.ident {
  min-width: 0;
}

.name {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 400;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

/* Every row shares the label; the ending is what differs, so it leads. */
.name-label {
  color: var(--tt-ink-2);
}

.name-tld {
  color: var(--tt-ink);
  font-weight: 600;
}

.free .name-tld,
.confirmed .name-tld {
  color: var(--tt-biro);
}

.state {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  align-items: baseline;
  margin: 4px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.86rem;
  line-height: 1.45;
}

/* A price can be one long string from a stranger; it must not widen the page. */
.reason {
  min-width: 0;
  overflow-wrap: anywhere;
}

.tone-word {
  flex: 0 0 auto;
  color: var(--tone);
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 750;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  justify-content: flex-end;
}

.tag {
  padding: 1px 6px;
  border: 1px solid var(--tt-ink-3);
  border-radius: 3px;
  color: var(--tt-ink-2);
  font-family: var(--tt-display);
  font-size: 0.72rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

/* Register: the one boxed control in a row, drawn with the full 2px rule. */
.register {
  border-width: 2px;
}

.action svg {
  width: 11px;
  height: 11px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Compact rows: taken names, scanned rather than read. */
.result.compact .result-row {
  grid-template-columns: 28px 48px minmax(140px, 0.8fr) minmax(0, 1.6fr) auto;
  gap: 12px;
  padding: 8px 4px 8px 0;
}

.result.compact .ident {
  display: contents;
}

.result.compact .name {
  font-size: 0.95rem;
}

.result.compact .name-tld {
  color: var(--tt-ink-2);
}

/* Only names you cannot simply register get the strike. */
.result:is(.taken, .parked, .forsale, .expiring, .reserved) .name-tld {
  text-decoration: line-through;
  text-decoration-color: var(--tt-graphite);
  text-decoration-thickness: 1.5px;
}

.result.compact .state {
  margin: 0;
  font-size: 0.8rem;
}

/* A fixed grid keeps "why?" on one vertical line down a list. Pinned to
   the last column: routine rows have no status line, and auto-placement
   would otherwise pull their actions one column left. */
.result.compact .actions {
  grid-column: -2 / -1;
  display: grid;
  grid-template-columns: 3.2rem 9.5rem;
  gap: 6px 14px;
  justify-content: end;
  justify-items: start;
}

.result.compact .actions .rdap {
  grid-column: 1 / -1;
}

/* Evidence: a boxed note set under the name. */
.evidence {
  margin: -2px 0 18px 104px;
  padding: 16px 18px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 8px;
  background: var(--tt-paper-hi);
}

.meaning {
  max-width: 68ch;
  margin: 0 0 6px;
  color: var(--tt-ink);
  font-size: 0.88rem;
  line-height: 1.55;
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px 22px;
  margin: 16px 0 0;
}

.fact {
  min-width: 0;
}

.fact dt {
  color: var(--tt-ink-3);
  font-family: var(--tt-display);
  font-size: 0.72rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.fact dd {
  margin: 2px 0 0;
  color: var(--tt-ink);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.fact dd.good {
  color: var(--tt-biro);
  font-weight: 600;
}
.fact dd.bad {
  color: var(--tt-red-ink);
  font-weight: 600;
}
.fact dd.warn {
  font-weight: 600;
}

.log {
  margin-top: 16px;
  border-top: 1px solid var(--tt-hair);
}

.log-toggle {
  width: 100%;
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 12px 0 0;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-family: var(--tt-display);
  font-size: 0.78rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  cursor: pointer;
}

/* A plain triangle, since the button is styled like a caption. */
.log-toggle::before {
  content: '▸';
}

.log-toggle[data-open]::before {
  content: '▾';
}

.log-toggle span {
  color: var(--tt-ink-3);
}

.log ol {
  display: grid;
  gap: 4px;
  margin: 10px 0 0;
  padding: 0;
  color: var(--tt-ink-2);
  font-family: var(--tt-mono);
  font-size: 0.75rem;
  line-height: 1.55;
  list-style: none;
  overflow-wrap: anywhere;
}

.log li.sub {
  padding-left: 14px;
  color: var(--tt-ink-3);
}

.log li.sub::before {
  content: '↳ ';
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

@media (max-width: 760px) {
  .result-row {
    grid-template-columns: 28px 44px minmax(0, 1fr);
    gap: 4px 10px;
    padding: 14px 0;
  }

  .actions {
    grid-column: 2 / -1;
    justify-content: flex-start;
    margin-top: 10px;
  }

  .actions .action {
    margin-left: auto;
  }

  .name {
    font-size: 1.15rem;
  }

  .result.compact .result-row {
    grid-template-columns: 28px 44px minmax(0, 1fr) auto;
    gap: 2px 10px;
    padding: 10px 0;
  }

  .result.compact .ident {
    display: block;
  }

  .result.compact .actions {
    grid-column: auto;
    grid-template-columns: 3rem auto;
    gap: 4px 10px;
    margin-top: 0;
  }

  .result.compact .actions .action {
    margin-left: 0;
  }

  .evidence {
    margin-left: 0;
    padding: 14px;
  }
}
</style>

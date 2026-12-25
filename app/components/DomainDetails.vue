<template>
  <!-- One domain: the answer, the next step, and how tiptil knows. -->
  <article id="domain-details" class="domain" :aria-label="domain">
    <div class="answer">
      <!-- Said again when the registry changes the answer. -->
      <div class="verdict" aria-live="polite">
        <span class="verdict-stamp" :class="getMarkLook(tone)" aria-hidden="true">
          <span class="tt-display">{{ parts.tld }}</span>
          <CatalogMark :key="`${domain} ${tone}`" :tone="tone" :variant="1" class="verdict-pen" />
        </span>
        <div class="verdict-text">
          <h3 class="domain-name mono">{{ parts.label }}<strong>{{ parts.tld }}</strong></h3>
          <strong class="verdict-word tt-display" :class="{ free: isFreeTone(tone) }">{{ TONE_LABELS[tone] }}</strong>
        </div>
      </div>
      <p class="meaning">{{ getResultMeaning(result) }}</p>

      <div class="next">
        <!-- As private as the first check, so it comes before anything that tells somebody else. -->
        <Button
          v-if="isUnanswered || isWaiting"
          class="tt-btn tt-btn-ink"
          :disabled="isWaiting"
          focusable-when-disabled
          :aria-label="`look up ${domain} again`"
          @click="session.checkOne(domain)"
        >
          <span v-if="isWaiting" class="tt-spinner" aria-hidden="true"></span>
          {{ isWaiting ? 'asking DNS…' : 'look up again' }}
        </Button>
        <PageHint
          v-if="canAsk(result) || isAsking(domain)"
          v-slot="{ props: trigger }"
          text="Your browser sends this domain to the registry (RDAP)."
        >
          <!-- Stays pressed until the answer is in, unless the visitor must agree first. -->
          <Button
            v-bind="trigger"
            class="tt-btn"
            :class="{ 'tt-btn-ink': !isUnanswered }"
            :disabled="isAsking(domain)"
            focusable-when-disabled
            :aria-label="`${askLabel}: ${domain}`"
            @click="request([domain])"
          >
            <span v-if="isAsking(domain)" class="tt-spinner" aria-hidden="true"></span>
            {{ askLabel }}
          </Button>
        </PageHint>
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
                class="tt-btn"
                :class="{ 'tt-btn-ink': isReadyToBuy }"
              >
                {{ action.label }}
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5h6.5V10M12.5 3.5L4 12" /></svg>
                <span class="visually-hidden">{{ domain }}. {{ action.opens }}</span>
              </a>
            </template>
          </Button>
        </PageHint>
        <Toggle
          v-if="isSaved(domain) || (tone !== 'taken' && tone !== 'reserved')"
          class="tt-btn save"
          :pressed="isSaved(domain)"
          :aria-label="`Save ${domain}`"
          @pressed-change="pressed => session.setSaved(domain, pressed)"
        >
          {{ isSaved(domain) ? 'saved' : 'save' }}
        </Toggle>
      </div>
    </div>

    <div class="evidence">
      <h4 class="tt-caps">What tiptil asked</h4>
      <dl class="facts">
        <div v-for="fact in getEvidenceFacts(result)" :key="fact.term" class="fact">
          <dt>{{ fact.term }}</dt>
          <dd :class="fact.emphasis">{{ fact.detail }}</dd>
        </div>
      </dl>

      <Collapsible v-if="log.length" class="log">
        <CollapsibleTrigger class="log-toggle tt-caps">
          technical log
          <span>{{ log.length }} steps</span>
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <ol class="mono">
            <li v-for="(line, index) in log" :key="index" :class="{ sub: line.sub }">{{ line.text }}</li>
          </ol>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import type { PageSession } from '~/composables/useSearchSession'
import {
  TONE_LABELS,
  formatReasonLog,
  getEvidenceFacts,
  getMarkLook,
  getResultAction,
  getResultMeaning,
  getResultTone,
  getUnsureCause,
  isFreeTone,
  splitDomain,
} from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession; result: DomainResult }>()

const { canAsk, isAsking, request } = props.session.lookups
const { isSaved } = props.session.shortlist

const domain = computed(() => props.result.domain)
const parts = computed(() => splitDomain(domain.value))
const tone = computed(() => getResultTone(props.result))
const action = computed(() => getResultAction(props.result))
const log = computed(() => formatReasonLog(props.result))

const isWaiting = computed(() => props.session.checks.isWaiting(domain.value))
const isUnanswered = computed(
  () => getMarkLook(tone.value) === 'unsure' && getUnsureCause(props.result) === 'no-answer',
)
// The shop comes first only when the registry has nothing to add.
const isReadyToBuy = computed(
  () => isFreeTone(tone.value) && !canAsk(props.result) && !isAsking(domain.value) && !isWaiting.value,
)

const askLabel = computed(() => {
  if (isAsking(domain.value)) return 'asking the registry…'
  return props.result.rdapVerification ? 'ask the registry again' : 'ask the registry'
})
</script>

<style scoped>
.domain {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  /* Going from mark to mark must not move what stands below. */
  min-height: 268px;
  scroll-margin: 60px 0 16px;
}

.answer,
.evidence {
  min-width: 0;
  padding: 18px 20px;
}

.evidence {
  border-left: var(--ds-border-rule);
}

.verdict {
  display: flex;
  gap: var(--ds-gap-section);
  align-items: center;
  margin-left: 8px;
}

.verdict-stamp {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  min-width: 84px;
  height: 52px;
  padding: 0 12px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  background: var(--ds-surface);
  font-size: var(--ds-text-2xl);
}

.verdict-stamp.unsure {
  border-style: dashed;
}

.verdict-stamp .tt-display {
  text-transform: none;
}

.verdict-pen {
  --pen-width: 2.8;
  top: -20%;
  left: -12%;
  width: 124%;
  height: 140%;
}

.verdict-text {
  min-width: 0;
}

.domain-name {
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-lg);
  font-weight: var(--ds-weight-regular);
  line-height: var(--ds-leading-snug);
  overflow-wrap: anywhere;
}

.domain-name strong {
  color: var(--ds-ink-1);
}

.verdict-word {
  font-size: var(--ds-text-3xl);
}

.verdict-word.free {
  color: var(--ds-pen);
}

.meaning {
  max-width: 68ch;
  margin: 16px 0 0;
  font-size: var(--ds-text-base);
}

.next {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline);
  align-items: center;
  margin-top: 18px;
}

.save[data-pressed] {
  border-color: var(--ds-pen);
  color: var(--ds-action-text);
  background: var(--ds-pen);
}

h4 {
  margin: 0;
  font-size: var(--ds-text-sm);
}

.facts {
  display: grid;
  gap: 5px;
  margin: 10px 0 0;
  font-size: var(--ds-text-sm);
}

.fact {
  display: grid;
  grid-template-columns: 170px minmax(0, 1fr);
  gap: var(--ds-gap-group);
}

.fact dt {
  color: var(--ds-ink-3);
}

.fact dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.fact dd:is(.good, .bad, .warn) {
  font-weight: var(--ds-weight-semibold);
}

.fact dd.good {
  color: var(--ds-pen);
}

.fact dd.bad {
  color: var(--ds-danger);
}

.log {
  margin-top: 10px;
}

.log-toggle {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
  min-height: 32px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-xs);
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
  color: var(--ds-ink-3);
}

.log ol {
  display: grid;
  gap: 4px;
  margin: 4px 0 0;
  padding: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-normal);
  list-style: none;
  overflow-wrap: anywhere;
}

.log li.sub {
  padding-left: 14px;
  color: var(--ds-ink-3);
}

.log li.sub::before {
  content: '↳ ';
}

@media (max-width: 1000px) {
  .domain {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  .evidence {
    border-top: var(--ds-border-rule);
    border-left: 0;
  }
}

@media (max-width: 640px) {
  .answer,
  .evidence {
    padding: 16px 14px;
  }

  .fact {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .next .tt-btn {
    flex: 1 1 auto;
  }

  .log-toggle {
    min-height: 44px;
  }
}
</style>

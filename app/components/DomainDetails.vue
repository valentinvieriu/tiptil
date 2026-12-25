<template>
  <!-- One domain: the answer, what to do next, and how tiptil knows. -->
  <div v-if="result" class="domain">
    <p class="verdict">
      <span class="verdict-stamp" aria-hidden="true">
        <span class="tt-display">{{ parts.tld }}</span>
        <CatalogMark :key="tone" :tone="tone" :variant="1" class="verdict-pen" />
      </span>
      <strong class="tt-display" :class="{ free: isFreeTone(tone) }">{{ TONE_LABELS[tone] }}</strong>
    </p>
    <p class="meaning">{{ getResultMeaning(result, registry) }}</p>

    <div class="next">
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
              :class="{ 'tt-btn-ink': action.emphasis === 'primary' }"
            >
              {{ action.label }}
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5h6.5V10M12.5 3.5L4 12" /></svg>
              <span class="visually-hidden">{{ domain }} ({{ action.opens }})</span>
            </a>
          </template>
        </Button>
      </PageHint>
      <!-- Agents have the same switch in the row. -->
      <Toggle
        v-if="tone !== 'taken' && tone !== 'reserved'"
        class="tt-btn"
        data-agent-hidden
        :pressed="isSaved(domain)"
        :aria-label="`save ${domain}`"
        @pressed-change="pressed => session.setSaved(domain, pressed)"
      >
        save
      </Toggle>
      <PageHint
        v-if="canAsk(result) || isAsking(domain)"
        v-slot="{ props: trigger }"
        text="Your browser sends this domain to the registry (RDAP)."
      >
        <!-- Stays pressed until the answer is in, unless the visitor must agree first. -->
        <Button
          v-bind="trigger"
          class="tt-link"
          :disabled="isAsking(domain)"
          focusable-when-disabled
          :aria-label="`${askLabel}: ${domain}`"
          @click="request([domain])"
        >
          <span v-if="isAsking(domain)" class="tt-spinner" aria-hidden="true"></span>
          {{ askLabel }}
        </Button>
      </PageHint>
    </div>

    <h3 class="tt-caps">What tiptil asked</h3>
    <dl class="facts">
      <div v-for="fact in getEvidenceFacts(result, registry)" :key="fact.term" class="fact">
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
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import {
  TONE_LABELS,
  formatReasonLog,
  getEvidenceFacts,
  getResultAction,
  getResultMeaning,
  getResultTone,
  isFreeTone,
  splitDomain,
} from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession; domain: string }>()

const { getSupportState, canAsk, isAsking, request } = props.session.lookups
const { isSaved } = props.session.shortlist

// Follows the page: an answer of the registry changes it while it is open.
const result = computed(() => props.session.checks.answers.get(props.domain)!)
const parts = computed(() => splitDomain(props.domain))
const tone = computed(() => getResultTone(result.value))
const registry = computed(() => getSupportState(result.value))
const action = computed(() => getResultAction(result.value))
const log = computed(() => formatReasonLog(result.value))

const askLabel = computed(() => {
  if (isAsking(props.domain)) return 'asking the registry…'
  return result.value.rdapVerification ? 'ask again' : 'ask the registry'
})
</script>

<style scoped>
.verdict {
  display: flex;
  gap: 22px;
  align-items: center;
  margin: 6px 0 0 8px;
  font-size: 2rem;
}

.verdict .free {
  color: var(--tt-biro);
}

.verdict-stamp {
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  min-width: 84px;
  height: 52px;
  padding: 0 12px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius-stamp);
  background: var(--tt-paper);
  font-size: 1.4rem;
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

.meaning {
  margin: 20px 0 0;
  font-size: 0.97rem;
  line-height: 1.55;
}

.next {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  align-items: center;
  margin-top: 20px;
}

.next .tt-btn[data-pressed] {
  border-color: var(--tt-biro);
  color: var(--tt-paper);
  background: var(--tt-biro);
}

h3 {
  margin: 28px 0 0;
  padding-top: 16px;
  border-top: 1px solid var(--tt-hair);
  font-size: 0.95rem;
}

.facts {
  display: grid;
  gap: 14px;
  margin: 14px 0 0;
}

.fact dt {
  color: var(--tt-ink-3);
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.fact dd {
  margin: 2px 0 0;
  font-size: 0.93rem;
  overflow-wrap: anywhere;
}

.fact dd:is(.good, .bad, .warn) {
  font-weight: 600;
}

.fact dd.good {
  color: var(--tt-biro);
}

.fact dd.bad {
  color: var(--tt-red-ink);
}

.log {
  margin-top: 22px;
  border-top: 1px solid var(--tt-hair);
}

.log-toggle {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 0;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-size: 0.87rem;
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
  margin: 4px 0 0;
  padding: 0;
  color: var(--tt-ink-2);
  font-size: 0.8rem;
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
</style>

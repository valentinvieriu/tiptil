<template>
  <div>
    <div :id="`name-${label}`" class="sheet-row sheet-grid name-row" :class="{ open: isOpen }" tabindex="-1">
      <div class="who">
        <div class="who-text">
          <Button
            class="name mono"
            :aria-expanded="isOpen"
            :aria-label="`open ${label}`"
            @click="session.toggleName(label)"
          >
            {{ label }}
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6L8 10.5 12.5 6" /></svg>
          </Button>
          <p v-if="why" class="why">{{ why }}</p>
        </div>
        <span class="tally tt-caps" :class="{ some: freeCount > 0 && !waitingCount }">{{ tally }}</span>
        <Button v-if="isInFocus && session.isChecking.value" class="tt-link" @click="session.stop()">stop</Button>
      </div>

      <div class="sheet-cells">
        <NameStamp
          v-for="tld in layout.columns"
          :key="tld"
          :class="{ minor: !isOpen && !leading.has(tld) }"
          :label="label"
          :tld="tld"
          :tone="toneOf(tld)"
          :saved="isSaved(`${label}${tld}`)"
        />
        <Button
          v-for="fold in folds"
          :key="fold.key"
          class="fold tt-caps"
          :class="{ some: fold.free > 0 }"
          data-agent-hidden
          :aria-label="`${fold.text}, ${fold.label} endings of ${label}`"
          @click="session.toggleName(label)"
        >
          {{ fold.text }}
        </Button>
      </div>
    </div>

    <NameDetails v-if="showsDetails" :session="session" :label="label" />
    <SuggestedNames v-for="block in likeThis" :key="block.id" :session="session" :block="block" nested />
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { NamesBlock } from '~/composables/useNameSheet'
import type { PageSession } from '~/composables/useSearchSession'
import { isFreeTone } from '~/utils/resultPresentation'

const props = defineProps<{
  session: PageSession
  label: string
  why?: string
}>()

// A closed row on a phone has room for this many stamps.
const MAX_LEADING = 5
const DETAILS_DELAY_MS = 1500

const { layout, blocks } = props.session.sheet
const { orderedEndings } = props.session.form
const { isSaved } = props.session.shortlist

const isInFocus = computed(() => props.session.requested.value?.label === props.label)
const isOpen = computed(() => isInFocus.value && props.session.isOpen.value)

const toneOf = (tld: string) => props.session.checks.getTone(`${props.label}${tld}`)
const countTones = (tlds: string[]) => {
  const tones = tlds.map(toneOf)
  return {
    free: tones.filter(isFreeTone).length,
    waiting: tones.filter(tone => tone === 'pending').length,
    skipped: tones.filter(tone => tone === 'skipped').length,
  }
}

const counts = computed(() => countTones(orderedEndings.value))
const freeCount = computed(() => counts.value.free)
const waitingCount = computed(() => counts.value.waiting)

const tally = computed(() => {
  const { free, waiting, skipped } = counts.value
  const asked = orderedEndings.value.length - skipped
  if (waiting > 0) return `${asked - waiting} of ${asked}`
  if (asked === 0) return 'not checked'
  return free > 0 ? `${free} free` : 'none free'
})

const folds = computed(() =>
  layout.value.folds.map(fold => {
    const { free, waiting, skipped } = countTones(fold.tlds)
    const text = waiting > 0 ? '…' : skipped === fold.tlds.length ? 'look up' : `${free} free`
    return { ...fold, free, text }
  }),
)

/** The first ending, then the free ones: what a small screen shows of a closed row. */
const leading = computed(() => {
  const [first = '', ...rest] = layout.value.columns
  const free = rest.filter(tld => isFreeTone(toneOf(tld)))
  return new Set([first, ...free, ...rest.filter(tld => !free.includes(tld))].slice(0, MAX_LEADING))
})

const likeThis = computed(() =>
  blocks.value.filter((block): block is NamesBlock => block.kind === 'ideas' && block.like === props.label),
)

// The details wait until the check is done, so that the lists do not jump. A
// domain with broken nameservers can take many seconds, and then they go ahead.
const showsDetails = ref(false)
let detailsTimer: ReturnType<typeof setTimeout> | undefined
watch(
  [isOpen, props.session.isChecking],
  ([open, checking]) => {
    clearTimeout(detailsTimer)
    showsDetails.value = open && (showsDetails.value || !checking)
    if (open && checking) detailsTimer = setTimeout(() => (showsDetails.value = true), DETAILS_DELAY_MS)
  },
  { immediate: true },
)
onUnmounted(() => clearTimeout(detailsTimer))
</script>

<style scoped>
.name-row {
  /* The head of the sheet stays on top. */
  scroll-margin: 60px 0 20px;
}

.name-row:focus {
  outline: none;
}

.name-row.open {
  border-bottom-color: transparent;
}

.who {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
  min-width: 0;
  padding-right: 18px;
}

.who-text {
  min-width: 0;
}

.name {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
  max-width: 100%;
  min-height: 32px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-snug);
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--ds-rule);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 5px;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.name:hover {
  text-decoration-color: var(--ds-ink-1);
}

.name svg {
  flex: none;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.open .name svg {
  transform: rotate(180deg);
}

.why {
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}

.tally {
  margin-left: auto;
  color: var(--ds-ink-3);
  font-size: var(--ds-text-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.tally.some,
.fold.some {
  color: var(--ds-pen);
}

.fold {
  height: 36px;
  padding: 0 4px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-ink-3);
  background: none;
  font-size: var(--ds-text-sm);
  white-space: nowrap;
  cursor: pointer;
}

.fold:hover {
  outline: 1.5px solid var(--ds-ink-1);
  outline-offset: 2px;
}

@media (max-width: 1180px) {
  .who {
    padding-right: 0;
  }
}

@media (max-width: 640px) {
  .minor,
  .name-row:not(.open) .fold {
    display: none;
  }

  .name {
    min-height: 40px;
  }
}
</style>

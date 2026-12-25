<template>
  <!-- One domain as a stamp. It opens what tiptil knows about the domain. -->
  <span
    v-if="tone === 'pending' || tone === 'skipped'"
    class="stamp"
    :class="tone"
    role="img"
    :aria-label="description"
  >
    <span class="stamp-tld" :style="{ fontSize }">{{ tld }}</span>
  </span>
  <!-- The keyboard stops only at the free ones. The open row lists them all. -->
  <Button
    v-else
    class="stamp"
    :class="[look, { saved, shown: isPanelOpen(details) }]"
    :tabindex="isFreeTone(tone) ? undefined : -1"
    data-agent-hidden
    :aria-label="description"
    :title="description"
    @click="togglePanel(details)"
  >
    <span class="stamp-tld" :style="{ fontSize }">{{ tld }}</span>
    <CatalogMark :key="tone" :tone="tone" :variant="variant" class="stamp-mark" />
  </Button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { isPanelOpen, togglePanel, type PanelView } from '~/utils/panel'
import { TONE_LABELS, isFreeTone, type BoardTone } from '~/utils/resultPresentation'
import { getStampFontSize } from '~/utils/sheetColumns'

const props = defineProps<{
  label: string
  tld: string
  tone: BoardTone
  saved?: boolean
}>()

const details = computed<PanelView>(() => ({ name: 'domain', domain: `${props.label}${props.tld}` }))
const description = computed(
  () => `${props.label}${props.tld}, ${TONE_LABELS[props.tone]}${props.saved ? ', saved' : ''}`,
)
const fontSize = computed(() => getStampFontSize(props.tld))

const look = computed(() => {
  if (isFreeTone(props.tone)) return 'free'
  return props.tone === 'unclear' || props.tone === 'error' ? 'unsure' : 'crossed'
})

// The same domain always gets the same pen stroke.
const variant = computed(() =>
  Array.from(`${props.label}${props.tld}`).reduce((sum, char) => sum + char.charCodeAt(0), 0),
)
</script>

<style scoped>
.stamp {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  height: 36px;
  padding: 0;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius-stamp);
  color: var(--tt-ink);
  background-color: var(--tt-paper-hi);
  font-family: var(--tt-display);
  font-stretch: 62%;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
}

.stamp-mark {
  --pen-width: 3;
  top: -22%;
  left: -12%;
  width: 124%;
  height: 144%;
}

button.stamp {
  cursor: pointer;
}

button.stamp:hover,
.stamp.shown {
  outline: 1.5px solid var(--tt-ink);
  outline-offset: 2px;
}

button.stamp:focus-visible {
  outline: 2px solid var(--tt-biro);
  outline-offset: 4px;
}

/* Saved: filled in with the same pen. */
.stamp.saved {
  color: var(--tt-paper);
  background: var(--tt-biro);
}

.stamp.pending {
  border-color: var(--tt-ink-3);
  color: var(--tt-ink-3);
}

.stamp.unsure {
  border-style: dashed;
}

/* Taken: halftone grey, struck in graphite, so it recedes. */
.stamp.crossed {
  border-color: var(--tt-ink-3);
  color: var(--tt-ink-3);
  background-color: var(--tt-paper);
  background-image: radial-gradient(var(--tt-dot) 0.9px, transparent 1.2px);
  background-size: 4px 4px;
}

/* Nobody asked yet: only a dot. */
.stamp.skipped {
  border-color: transparent;
  background: none;
}

.stamp.skipped .stamp-tld {
  display: none;
}

.stamp.skipped::after {
  content: '';
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--tt-graphite);
}

/* The head of the column says which ending it is. */
@media (min-width: 1181px) {
  .stamp.crossed .stamp-tld {
    visibility: hidden;
  }
}

@media (max-width: 1180px) {
  .stamp.skipped {
    display: none;
  }
}
</style>

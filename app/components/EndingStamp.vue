<template>
  <!-- One ending: a printed box, the mark that a check draws on it, and a caption. -->
  <span class="ending" :class="[entry.tone, { packed }]">
    <span class="stamp">
      <span class="stamp-tld" :style="{ '--fit': fit }">{{ entry.tld }}</span>
      <CatalogMark
        v-if="isMarked"
        :key="entry.tone"
        :tone="entry.tone as ResultTone"
        :variant="variant"
        class="cell-mark"
      />
    </span>
    <span class="cell-cap" aria-hidden="true">
      <span class="cell-code">{{ code }}</span>
      <span v-if="!idle && !packed && entry.tone !== 'pending'" class="cell-state">{{ TONE_LABELS[entry.tone] }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TONE_LABELS, type BoardEntry, type ResultTone } from '~/utils/resultPresentation'

const props = defineProps<{
  entry: BoardEntry
  code: string
  idle?: boolean
  packed?: boolean
}>()

const isMarked = computed(() => props.entry.tone !== 'pending' && props.entry.tone !== 'skipped')

// Type size as a share of the stamp width, so long endings still fit.
const fit = computed(() => {
  const { length } = props.entry.tld
  if (length <= 3) return 34
  if (length <= 4) return 30
  if (length <= 5) return 25
  if (length <= 6) return 21
  if (length <= 8) return 17
  if (length <= 10) return 14
  return 12
})

const variant = computed(() => Array.from(props.entry.tld).reduce((sum, char) => sum + char.charCodeAt(0), 0))
</script>

<style scoped>
.ending {
  display: grid;
  gap: 7px;
}

/* The stamp: a printed box with the ending set inside it. */
.stamp {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius-stamp);
  background-color: var(--tt-paper-hi);
  container-type: inline-size;
  transition:
    border-color 300ms ease,
    background-color 300ms ease,
    outline-color 140ms ease;
}

.stamp-tld {
  max-width: 92%;
  overflow: hidden;
  color: var(--tt-ink);
  font-family: var(--tt-display);
  font-size: calc(var(--fit) * 1cqi);
  font-stretch: 62%;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  transition: color 300ms ease;
}

.cell-mark {
  top: -15.8%;
  left: -12%;
  width: 124%;
  height: 131.6%;
}

.cell-cap {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
  align-items: baseline;
  min-height: 1.1rem;
  font-family: var(--tt-display);
  font-size: 0.74rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.2;
  text-transform: uppercase;
}

.cell-code {
  font-variant-numeric: tabular-nums;
}

.cell-state {
  color: var(--tt-ink-3);
  font-weight: 600;
}

/* While a check runs, cells not yet answered are printed faint. */
.pending .stamp {
  border-color: var(--tt-ink-3);
}

.pending .stamp-tld,
.pending .cell-code {
  color: var(--tt-ink-3);
}

.free .cell-state,
.confirmed .cell-state {
  color: var(--tt-biro);
}

.unclear .stamp,
.error .stamp {
  border-style: dashed;
}

.unclear .cell-state,
.error .cell-state {
  color: var(--tt-ink);
}

/* Taken: halftone grey, struck in graphite, so it recedes. */
:is(.taken, .parked, .forsale, .expiring, .reserved) .stamp {
  border-color: var(--tt-ink-3);
  background-color: var(--tt-paper);
  background-image: radial-gradient(var(--tt-dot) 0.9px, transparent 1.2px);
  background-size: 4px 4px;
}

:is(.taken, .parked, .forsale, .expiring, .reserved) .stamp-tld {
  color: var(--tt-ink-3);
}

.skipped {
  opacity: 0.45;
}

.skipped .stamp {
  border-style: dotted;
}

.packed .stamp {
  aspect-ratio: 16 / 10;
}

.packed .cell-mark {
  --pen-width: 3;
}

.packed .cell-cap {
  font-size: 0.68rem;
}
</style>

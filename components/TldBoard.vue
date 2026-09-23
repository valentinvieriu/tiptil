<template>
  <div class="board">
    <div v-for="section in sections" :key="section.key" class="board-section">
      <p v-if="section.label" class="board-section-label">
        <span class="tt-say">{{ section.label }}</span> <span class="n">{{ section.entries.length }}</span>
      </p>
      <ul class="tiles" role="list">
        <li v-for="entry in section.entries" :key="entry.domain" :class="{ wide: entry.tld.length >= WIDE_TLD_LENGTH }">
          <button
            type="button"
            class="tile"
            :class="entry.tone"
            :disabled="entry.tone === 'pending' || entry.tone === 'skipped'"
            :aria-label="`${entry.domain}: ${TONE_LABELS[entry.tone]}`"
            :title="`${entry.domain}: ${TONE_LABELS[entry.tone]}`"
            @click="emit('select', entry.domain)"
          >
            <span class="tile-tld mono">{{ entry.tld }}</span>
            <span class="tile-mark" aria-hidden="true">
              <svg v-if="entry.tone === 'confirmed'" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
            </span>
          </button>
        </li>
      </ul>
    </div>

    <ul v-if="legend.length > 1" class="legend" aria-label="Legend">
      <li v-for="tone in legend" :key="tone" :class="tone">
        <span class="legend-swatch" aria-hidden="true"></span>
        {{ TONE_LABELS[tone] }}
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TLD_GROUPS, TONE_LABELS, type BoardEntry, type BoardTone } from '~/utils/resultPresentation'

const props = defineProps<{
  entries: BoardEntry[]
}>()

const emit = defineEmits<{
  select: [domain: string]
}>()

// Long endings (.website, .photography) take two cells rather than truncate.
const WIDE_TLD_LENGTH = 8

const LEGEND_ORDER: BoardTone[] = ['free', 'confirmed', 'unclear', 'premium', 'parked', 'taken', 'error', 'pending', 'skipped']

const sections = computed(() => {
  const groupKeys = new Set(props.entries.map(entry => entry.group ?? 'other'))

  // Label sections only when a scan spans several groups; for a single
  // group the headings would be noise.
  if (groupKeys.size <= 1) {
    return [{ key: 'all', label: '', entries: props.entries }]
  }

  const known = TLD_GROUPS
    .map(group => ({
      key: group.key,
      label: group.label.toLowerCase(),
      entries: props.entries.filter(entry => entry.group === group.key),
    }))
    .filter(section => section.entries.length > 0)

  const other = props.entries.filter(entry => !entry.group)
  return other.length > 0 ? [...known, { key: 'other', label: 'other', entries: other }] : known
})

const legend = computed(() => {
  const present = new Set(props.entries.map(entry => entry.tone))
  return LEGEND_ORDER.filter(tone => present.has(tone))
})
</script>

<style scoped>
.board {
  display: grid;
  gap: 18px;
}

.board-section-label {
  margin: 0 0 8px;
  color: var(--tt-mute);
  font-size: 1.05rem;
}

.board-section-label .n {
  margin-left: 4px;
  color: var(--tt-faint);
  font-family: var(--tt-text);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  grid-auto-flow: row dense;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tiles li.wide {
  grid-column: span 2;
}

/* Every ending waits in the dark until its answer arrives. */
.tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 12px;
  color: var(--tt-faint);
  background: var(--tt-recess);
  font-size: 0.875rem;
  font-weight: 300;
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.22);
  cursor: pointer;
  transition: background-color 500ms ease, color 500ms ease, box-shadow 500ms ease, transform 160ms ease;
}

.tile:not(:disabled):hover {
  transform: translateY(-1px);
  color: var(--tt-mute);
}

.tile:disabled {
  cursor: default;
}

.tile-tld {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tile-mark {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  width: 12px;
  height: 12px;
}

.tile-mark::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.tile-mark svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tile.confirmed .tile-mark::before {
  display: none;
}

/* Only tones with a mark reserve room for it, so long endings fit. */
.tile.taken .tile-mark,
.tile.pending .tile-mark {
  display: none;
}

:global(.light) .tile {
  box-shadow: inset 0 1px 2px rgb(27 36 48 / 0.07);
}

/* Lit: names you can have. The flicker runs once, as the lamp comes on. */
.tile.free,
.tile.confirmed {
  color: var(--tt-lit-ink);
  background: linear-gradient(180deg, var(--tt-lit-top), var(--tt-lit-bottom));
  font-weight: 450;
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--tt-lamp) 60%, transparent),
    0 0 26px var(--tt-lamp-halo),
    0 6px 18px -8px var(--tt-lamp-halo);
  animation: lamp-on 900ms ease-out;
}

.tile.free:not(:disabled):hover,
.tile.confirmed:not(:disabled):hover {
  color: var(--tt-lit-ink);
}

.tile.free .tile-mark::before {
  background: var(--tt-lit-ink);
  opacity: 0.5;
}

.tile.unclear,
.tile.error {
  color: var(--tt-unsure);
  background: var(--tt-unsure-bg);
  font-weight: 400;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tt-unsure) 35%, transparent);
  animation: candle 5s ease-in-out infinite;
}

.tile.unclear .tile-mark::before,
.tile.error .tile-mark::before {
  box-shadow: inset 0 0 0 1.5px var(--tt-unsure);
}

.tile.unclear:not(:disabled):hover,
.tile.error:not(:disabled):hover {
  color: var(--tt-unsure);
}

.tile.premium {
  color: var(--tt-premium);
  background: var(--tt-premium-bg);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tt-premium) 35%, transparent);
}

.tile.premium .tile-mark::before {
  border-radius: 1px;
  background: var(--tt-premium);
  transform: rotate(45deg) scale(0.85);
}

.tile.parked .tile-mark::before {
  background: var(--tt-parked);
  opacity: 0.85;
}

.tile.pending {
  color: var(--tt-faint);
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--tt-line-soft);
}

.tile.pending .tile-tld {
  opacity: 0.45;
}

.tile.skipped {
  color: var(--tt-faint);
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--tt-line-soft);
  opacity: 0.6;
}

.tile.skipped .tile-mark::before {
  width: 6px;
  height: 1px;
  border-radius: 0;
  background: var(--tt-faint);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin: 0;
  padding: 0;
  color: var(--tt-faint);
  font-size: 0.8rem;
  list-style: none;
}

.legend li {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.legend-swatch {
  width: 14px;
  height: 10px;
  border-radius: 3px;
  background: var(--tt-recess);
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.legend .free .legend-swatch,
.legend .confirmed .legend-swatch {
  background: linear-gradient(180deg, var(--tt-lit-top), var(--tt-lit-bottom));
  box-shadow: 0 0 8px var(--tt-lamp-halo);
}

.legend .unclear .legend-swatch,
.legend .error .legend-swatch {
  background: var(--tt-unsure-bg);
  box-shadow: inset 0 0 0 1px var(--tt-unsure);
}

.legend .premium .legend-swatch {
  background: var(--tt-premium-bg);
  box-shadow: inset 0 0 0 1px var(--tt-premium);
}

.legend .parked .legend-swatch {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tt-parked);
  box-shadow: none;
}

.legend .pending .legend-swatch,
.legend .skipped .legend-swatch {
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

@keyframes lamp-on {
  0% { filter: brightness(0.35); opacity: 0.35; }
  18% { filter: brightness(1.15); opacity: 1; }
  28% { filter: brightness(0.75); }
  45% { filter: brightness(1.05); }
  100% { filter: none; opacity: 1; }
}

@keyframes candle {
  0%, 48%, 100% { opacity: 1; }
  52% { opacity: 0.72; }
  56% { opacity: 0.95; }
  60% { opacity: 0.8; }
  66% { opacity: 1; }
}

@media (max-width: 640px) {
  .tiles {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .tile {
    height: 40px;
    padding: 0 8px;
    font-size: 0.8rem;
  }
}
</style>

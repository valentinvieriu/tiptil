<template>
  <div class="catalog" :class="{ packed, idle }">
    <ul v-if="!idle && legend.length > 1" class="key-strip" aria-label="What the marks mean">
      <li v-for="tone in legend" :key="tone">
        <span class="key-stamp" aria-hidden="true">
          <CatalogMark v-if="MARKED.has(tone)" :tone="tone" still class="key-mark" />
        </span>
        {{ TONE_LABELS[tone] }}
      </li>
    </ul>

    <section
      v-for="group in groups"
      :key="group.letter"
      class="group"
      :aria-label="`Group ${group.letter}, ${group.label}`"
    >
      <header class="group-head">
        <span class="group-letter" aria-hidden="true">{{ group.letter }}</span>
        <span class="group-name tt-caps">{{ group.label }}</span>
        <span class="group-count">{{ group.entries.length }}</span>
      </header>

      <ul class="cells" role="list">
        <li v-for="entry in group.entries" :key="entry.domain" class="cell" :class="entry.tone">
          <button
            type="button"
            class="cell-btn"
            :disabled="idle || entry.tone === 'pending' || entry.tone === 'skipped'"
            :aria-label="
              idle ? `${entry.domain}, ${entry.code}` : `${entry.domain}, ${entry.code}: ${TONE_LABELS[entry.tone]}`
            "
            :title="idle ? entry.domain : `${entry.domain}: ${TONE_LABELS[entry.tone]}`"
            @click="emit('select', entry.domain)"
          >
            <span class="stamp">
              <span class="stamp-tld" :style="{ '--fit': fit(entry.tld) }">{{ entry.tld }}</span>
              <CatalogMark
                v-if="MARKED.has(entry.tone)"
                :key="entry.tone"
                :tone="entry.tone"
                :variant="variantOf(entry.tld)"
                class="cell-mark"
              />
            </span>
            <span class="cell-cap" aria-hidden="true">
              <span class="cell-code">{{ entry.code }}</span>
              <span v-if="!idle && !packed && entry.tone !== 'pending'" class="cell-state">{{
                TONE_LABELS[entry.tone]
              }}</span>
            </span>
          </button>
        </li>
      </ul>
    </section>

    <section v-if="idle" class="key-guide" aria-labelledby="key-guide-title">
      <h3 id="key-guide-title" class="key-guide-title tt-caps">What the marks mean</h3>
      <p class="key-guide-intro">
        Each box is one ending. During a check, tiptil circles the free endings and crosses out the taken ones. Click a
        marked box to go to its result.
      </p>
      <ul class="key-guide-list" role="list">
        <li v-for="tone in GUIDE_TONES" :key="tone" class="key-guide-item">
          <span class="key-stamp key-stamp-lg" aria-hidden="true">
            <CatalogMark :tone="tone" still class="key-mark" />
          </span>
          <span class="key-guide-copy">
            <strong class="tt-caps">{{ TONE_LABELS[tone] }}</strong>
            <span>{{ TONE_HINTS[tone] }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  TLD_GROUPS,
  TONE_HINTS,
  TONE_LABELS,
  getEndingCodes,
  getGroupLetter,
  type BoardEntry,
  type BoardTone,
  type ResultTone,
} from '~/utils/resultPresentation'

const props = defineProps<{
  entries: BoardEntry[]
  // Before any check the catalog is a preview: printed, but unmarked.
  idle?: boolean
}>()

const emit = defineEmits<{
  select: [domain: string]
}>()

// Past this many endings the cells pack edge to edge, like a real catalog page.
const PACKED_AFTER = 40

const MARKED = new Set<BoardTone>(['free', 'confirmed', 'unclear', 'error', 'premium', 'parked', 'taken'])
const LEGEND_ORDER: BoardTone[] = ['free', 'confirmed', 'unclear', 'premium', 'parked', 'taken', 'error', 'skipped']
const GUIDE_TONES: ResultTone[] = ['free', 'confirmed', 'unclear', 'premium', 'parked', 'taken']

const packed = computed(() => props.entries.length > PACKED_AFTER)

const groups = computed(() => {
  const codes = getEndingCodes(props.entries)
  const byLetter = new Map<string, { letter: string; label: string; entries: Array<BoardEntry & { code: string }> }>()

  props.entries.forEach(entry => {
    const letter = getGroupLetter(entry.group)
    if (!byLetter.has(letter)) {
      const label = TLD_GROUPS.find(group => group.key === entry.group)?.label ?? 'Other'
      byLetter.set(letter, { letter, label, entries: [] })
    }
    byLetter.get(letter)!.entries.push({ ...entry, code: codes.get(entry.domain) ?? '' })
  })

  return Array.from(byLetter.values()).sort((a, b) => a.letter.localeCompare(b.letter))
})

const legend = computed(() => {
  const present = new Set(props.entries.map(entry => entry.tone))
  return LEGEND_ORDER.filter(tone => present.has(tone))
})

// Type size as a share of the stamp width, so long endings still fit.
const fit = (tld: string) => {
  const length = tld.length
  if (length <= 3) return 34
  if (length <= 4) return 30
  if (length <= 5) return 25
  if (length <= 6) return 21
  if (length <= 8) return 17
  if (length <= 10) return 14
  return 12
}

const variantOf = (tld: string) => Array.from(tld).reduce((sum, char) => sum + char.charCodeAt(0), 0)
</script>

<style scoped>
.catalog {
  display: grid;
  gap: 30px;
}

/* Group headers: a red letter block, like the key of a printed catalog. */
.group-head {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 14px;
  padding-bottom: 8px;
  border-bottom: 1.5px solid var(--tt-ink);
}

.group-letter {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 3px;
  color: var(--tt-on-red);
  background: var(--tt-red);
  font-family: var(--tt-display);
  font-size: 0.95rem;
  font-stretch: 70%;
  font-weight: 850;
}

.group-name {
  font-size: 0.95rem;
}

.group-count {
  margin-left: auto;
  color: var(--tt-ink-3);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.cells {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 22px 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cell-btn {
  display: grid;
  gap: 7px;
  width: 100%;
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cell-btn:disabled {
  cursor: default;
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

.cell-btn:not(:disabled):hover .stamp {
  outline: 1.5px solid var(--tt-ink);
  outline-offset: 2px;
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
.confirmed .cell-state,
.premium .cell-state {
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
.taken .stamp,
.parked .stamp {
  border-color: var(--tt-ink-3);
  background-color: var(--tt-paper);
  background-image: radial-gradient(var(--tt-dot) 0.9px, transparent 1.2px);
  background-size: 4px 4px;
}

.taken .stamp-tld,
.parked .stamp-tld {
  color: var(--tt-ink-3);
}

.skipped .cell-btn {
  opacity: 0.45;
}

.skipped .stamp {
  border-style: dotted;
}

/* Packed: over 40 endings, cells sit edge to edge and drop the state word. */
.packed .cells {
  grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  gap: 12px 10px;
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

/* Key strip above a marked catalog. */
.key-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin: 0;
  padding: 0;
  font-family: var(--tt-display);
  font-size: 0.74rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  list-style: none;
}

.key-strip li {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.key-stamp {
  position: relative;
  flex: 0 0 auto;
  width: 22px;
  height: 17px;
  border: 1.2px solid var(--tt-ink);
  border-radius: 2px;
  background: var(--tt-paper-hi);
}

.key-mark {
  --pen-width: 3.4;
  top: -15.8%;
  left: -12%;
  width: 124%;
  height: 131.6%;
}

/* The first-run key, printed under the preview catalog. */
.key-guide {
  padding-top: 22px;
  border-top: 1.5px solid var(--tt-ink);
}

.key-guide-title {
  margin: 0;
  font-size: 1rem;
}

.key-guide-intro {
  max-width: 62ch;
  margin: 6px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.9rem;
}

.key-guide-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 18px 26px;
  margin: 20px 0 0;
  padding: 0;
  list-style: none;
}

.key-guide-item {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.key-stamp-lg {
  width: 46px;
  height: 35px;
  margin: 6px 4px 0;
  border-width: 1.5px;
}

.key-stamp-lg .key-mark {
  --pen-width: 2.6;
}

.key-guide-copy {
  display: grid;
  gap: 1px;
  color: var(--tt-ink-2);
  font-size: 0.86rem;
  line-height: 1.45;
}

.key-guide-copy strong {
  color: var(--tt-ink);
  font-size: 0.86rem;
}

@media (max-width: 640px) {
  .cells {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 14px;
  }

  .packed .cells {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px 8px;
  }
}
</style>

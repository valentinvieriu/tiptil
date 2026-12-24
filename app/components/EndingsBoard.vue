<template>
  <div class="catalog" :class="{ packed }">
    <div v-if="!idle && legend.length > 1" class="key-strip">
      <ul class="key-list" aria-label="Marks in use">
        <li v-for="tone in legend" :key="tone">
          <span class="key-stamp" aria-hidden="true">
            <CatalogMark v-if="isResultTone(tone)" :tone="tone" still class="key-mark" />
          </span>
          {{ TONE_LABELS[tone] }}
        </li>
      </ul>
      <Popover presentation="auto">
        <PopoverTrigger class="tt-link">what do the marks mean?</PopoverTrigger>
        <PopoverContent class="page-popup marks-popup" align="end" :side-offset="8">
          <PopoverTitle class="key-guide-title tt-caps">What the marks mean</PopoverTitle>
          <MarkGuide />
          <PopoverClose class="tt-link marks-close">close</PopoverClose>
        </PopoverContent>
      </Popover>
    </div>

    <!-- Before a check: a preview, printed but unmarked. -->
    <template v-if="idle">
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
          <li v-for="entry in group.entries" :key="entry.domain">
            <EndingStamp :entry="entry" :code="entry.code" :packed="packed" idle />
          </li>
        </ul>
      </section>

      <section class="key-guide" aria-labelledby="key-guide-title">
        <h3 id="key-guide-title" class="key-guide-title tt-caps">What the marks mean</h3>
        <p class="key-guide-intro">
          Each box is one ending. During a check, tiptil circles the free endings and crosses out the taken ones. Click
          a marked box to go to its result.
        </p>
        <MarkGuide />
      </section>
    </template>

    <!-- With answers: a list to pick from. Choosing an ending goes to its result. -->
    <Listbox
      v-else
      orientation="horizontal"
      activation="manual"
      aria-label="Results by ending"
      :value="selected || null"
      @value-change="domain => domain && emit('select', domain)"
    >
      <div class="board" role="presentation">
        <ListboxGroup v-for="group in groups" :key="group.letter" class="group">
          <div class="group-head">
            <span class="group-letter" aria-hidden="true">{{ group.letter }}</span>
            <ListboxGroupLabel class="group-name tt-caps">{{ group.label }}</ListboxGroupLabel>
            <span class="group-count" aria-hidden="true">{{ group.entries.length }}</span>
          </div>
          <div class="cells" role="presentation">
            <ListboxItem
              v-for="entry in group.entries"
              :key="entry.domain"
              class="cell"
              :value="entry.domain"
              :disabled="entry.tone === 'pending' || entry.tone === 'skipped'"
              :label="entry.tld.slice(1)"
              :title="`${entry.domain}: ${TONE_LABELS[entry.tone]}`"
            >
              <!-- Read by screen readers and agents; the mark says the same to the eye. -->
              <span class="visually-hidden">{{ entry.domain }}: {{ TONE_LABELS[entry.tone] }}</span>
              <EndingStamp :entry="entry" :code="entry.code" :packed="packed" aria-hidden="true" />
            </ListboxItem>
          </div>
        </ListboxGroup>
      </div>
    </Listbox>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  GUIDE_TONES,
  TLD_GROUPS,
  TONE_LABELS,
  getEndingCodes,
  getGroupLetter,
  type BoardEntry,
  type BoardTone,
  type ResultTone,
} from '~/utils/resultPresentation'

const props = defineProps<{
  entries: BoardEntry[]
  // No check yet.
  idle?: boolean
  // The result that the page points at right now.
  selected?: string
}>()

const emit = defineEmits<{
  select: [domain: string]
}>()

// Past this many endings the cells pack edge to edge, like a real catalog page.
const PACKED_AFTER = 40
const LEGEND_ORDER: BoardTone[] = [...GUIDE_TONES, 'error', 'skipped']

const isResultTone = (tone: BoardTone): tone is ResultTone => tone !== 'pending' && tone !== 'skipped'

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
</script>

<style scoped>
.catalog,
.board {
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

.cell {
  position: relative;
  cursor: pointer;
}

.cell[data-disabled] {
  cursor: default;
}

.cell:not([data-disabled]):hover :deep(.stamp) {
  outline: 1.5px solid var(--tt-ink);
  outline-offset: 2px;
}

/* Packed: over 40 endings, cells sit edge to edge and drop the state word. */
.packed .cells {
  grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  gap: 12px 10px;
}

/* Key strip above a marked catalog. */
.key-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
  align-items: center;
  justify-content: space-between;
}

.key-list {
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

.key-list li {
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

:global(.marks-popup) {
  width: min(560px, calc(100vw - 24px));
  max-height: var(--available-height, 80vh);
  padding: 18px 20px 14px;
  overflow-y: auto;
}

.marks-close {
  margin-top: 14px;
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

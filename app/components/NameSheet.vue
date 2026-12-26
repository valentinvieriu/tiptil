<template>
  <!-- Every name is a row, and every ending a column. -->
  <section class="sheet" :style="{ '--sheet-columns': columnWidths }" aria-label="Names" :data-check="state">
    <div class="sheet-head sheet-grid">
      <div class="sheet-corner">
        <span class="tt-caps">{{ endings.length }} {{ endings.length === 1 ? 'ending' : 'endings' }}</span>
        <Button
          class="tt-link"
          :aria-expanded="isPanelOpen({ name: 'endings' })"
          @click="togglePanel({ name: 'endings' })"
        >
          choose endings
        </Button>
      </div>
      <!-- With several names, a column head brings the names that are free there to the top. -->
      <Toolbar v-if="labels.length > 1" class="sheet-cells" aria-label="Sort the names by an ending">
        <ToolbarButton
          v-for="tld in layout.columns"
          :key="tld"
          class="column"
          data-agent-hidden
          :aria-label="`names with a free ${tld} first`"
          :aria-pressed="sortedBy === tld"
          :title="sortedBy === tld ? 'Back to the usual order' : `Names with a free ${tld} first`"
          :style="{ fontSize: getStampFontSize(tld) }"
          @click="sortedBy = sortedBy === tld ? '' : tld"
        >
          {{ tld }}
        </ToolbarButton>
        <span v-for="fold in layout.folds" :key="fold.key" class="column-fold tt-caps">
          {{ fold.label }} {{ fold.tlds.length }}
        </span>
      </Toolbar>
      <div v-else class="sheet-cells" aria-hidden="true">
        <span v-for="tld in layout.columns" :key="tld" class="column" :style="{ fontSize: getStampFontSize(tld) }">
          {{ tld }}
        </span>
        <span v-for="fold in layout.folds" :key="fold.key" class="column-fold tt-caps">
          {{ fold.label }} {{ fold.tlds.length }}
        </span>
      </div>
    </div>

    <SheetPreview v-if="blocks.length === 0" :session="session" />
    <template v-else>
      <PageNotice v-if="showSearchNotice" :tone="checkError ? 'danger' : undefined">
        <strong v-if="checkError">{{ checkError }}</strong>
        <strong v-else-if="wasCancelled">You stopped the check.</strong>
        {{ done }} of {{ total }} {{ total === 1 ? 'domain' : 'domains' }} checked.
        <template #action>
          <Button v-if="isChecking" class="tt-link" @click="session.stop()">stop</Button>
          <Button :hidden="isChecking" class="tt-link" @click="session.finishSearch">
            {{ checkError ? 'retry search' : 'look up the rest' }}
          </Button>
        </template>
      </PageNotice>

      <template v-if="sortedBy">
        <p class="sorted">
          <span>Names with a free <strong class="mono">{{ sortedBy }}</strong> first.</span>
          <Button class="tt-link" @click="sortedBy = ''">usual order</Button>
        </p>
        <SuggestedNames v-if="report" :session="session" :block="report" report-only />
        <NameRow v-for="name in sorted" :key="name.label" :session="session" :label="name.label" :why="name.why" flat />
      </template>
      <template v-for="block in topBlocks" v-else :key="block.id">
        <NameRow v-if="block.kind === 'name'" :session="session" :label="block.label" />
        <SuggestedNames v-else :session="session" :block="block" />
      </template>

      <footer class="sheet-foot">
        <MarkLegend :tones="tones" />
        <div class="sheet-actions">
          <Button class="tt-link" @click="openPanel({ name: 'how' })">what the marks mean</Button>
          <Button v-if="linked.length" class="tt-link" @click="copyLink">
            copy a link to {{ linked.length === 1 ? 'this name' : `${linked.length} names` }}
          </Button>
          <Button class="tt-link" @click="emit('start-over')">start over</Button>
        </div>
      </footer>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from '@ui-sdk/vue/toast'
import type { NamesBlock } from '~/composables/useNameSheet'
import type { PageSession } from '~/composables/useSearchSession'
import { MAX_LISTED_NAMES } from '~/config/appConfig'
import { isPanelOpen, openPanel, togglePanel } from '~/utils/panel'
import { GUIDE_TONES, RESULT_TONES, getMarkLook, type BoardTone } from '~/utils/resultPresentation'
import { getStampFontSize } from '~/utils/sheetColumns'
import { buildUrlHash } from '~/utils/urlState'

const props = defineProps<{ session: PageSession }>()
const emit = defineEmits<{ 'start-over': [] }>()

const { blocks, labels, layout } = props.session.sheet
const { endings, orderedEndings } = props.session.form
const { state, naming, checks, done, total, isChecking, wasCancelled, checkError, unchecked, openName, searched } =
  props.session

// A closed row has no notices or controls of its own.
const showSearchNotice = computed(
  () =>
    total.value > 0 &&
    !props.session.linkInvalid.value &&
    (searched.value.length > 1 || !searched.value.includes(openName.value)) &&
    (isChecking.value || checkError.value || unchecked.value > 0),
)

// Names like another one stand under the row of that name.
const topBlocks = computed(() => blocks.value.filter(block => block.kind === 'name' || !block.like))

const columnWidths = computed(
  // Not wider, or a few endings would stretch the pen marks.
  () => `repeat(${layout.value.columns.length}, minmax(0, 92px)) ${layout.value.folds.map(() => '84px').join(' ')}`,
)

// --- Which of my names is free with .com? ---

const sortedBy = ref('')
// Sorting only moves rows. Keep the current request, its Stop button and its answer.
const latest = ref<number>()
watch(
  naming.running,
  block => {
    if (block) latest.value = block.id
  },
  { immediate: true },
)
const report = computed(
  () =>
    blocks.value.find((block): block is NamesBlock => block.kind === 'ideas' && block.id === latest.value) ??
    blocks.value.find((block): block is NamesBlock => block.kind === 'ideas'),
)
watch([labels, () => layout.value.columns], ([names, columns]) => {
  if (names.length < 2 || !columns.includes(sortedBy.value)) sortedBy.value = ''
})

const rank = (tone: BoardTone): number => {
  if (tone === 'skipped') return 5
  if (tone === 'pending') return 2
  const look = getMarkLook(tone)
  if (look !== 'crossed') return look === 'free' ? 0 : 1
  return tone === 'taken' || tone === 'reserved' ? 4 : 3
}

const sorted = computed(() =>
  blocks.value
    .flatMap(block => {
      if (block.kind === 'name') return [{ label: block.label, why: '' }]
      // The report keeps the unavailable names as links, just as it does in the usual order.
      if (block.id !== report.value?.id) return block.names
      return block.names.filter(
        ({ label }) => label === openName.value || props.session.sheet.suggestionState(label) === 'show',
      )
    })
    .map(name => ({ ...name, rank: rank(checks.getTone(`${name.label}${sortedBy.value}`)) }))
    .sort((a, b) => a.rank - b.rank),
)

// --- Under the sheet ---

const tones = computed(() => {
  const present = new Set(labels.value.flatMap(label => orderedEndings.value.map(tld => checks.getTone(label + tld))))
  const ordered = [...GUIDE_TONES, ...RESULT_TONES.filter(tone => !GUIDE_TONES.includes(tone)), 'skipped' as const]
  return ordered.filter(tone => present.has(tone))
})

const linked = computed(() => labels.value.slice(0, MAX_LISTED_NAMES))

const copyLink = async () => {
  const hash = buildUrlHash({ names: linked.value, tlds: orderedEndings.value })
  try {
    await navigator.clipboard.writeText(`${location.origin}${location.pathname}${hash}`)
    toast('Link copied. Whoever opens it sees the names.')
  } catch {
    toast.error('The browser did not allow the copy.')
  }
}
</script>

<!-- Not scoped: the rows, the preview and the suggestions share this grid. -->
<style>
.sheet {
  --sheet-name: 300px;
}

.sheet-grid {
  display: grid;
  grid-template-columns: var(--sheet-name) minmax(0, 1fr);
  align-items: center;
}

.sheet-cells {
  display: grid;
  grid-template-columns: var(--sheet-columns);
  gap: 8px;
  align-items: center;
}

.sheet-head {
  position: sticky;
  top: 0;
  z-index: 4;
  padding: 7px 0 5px;
  border-top: var(--ds-border-panel);
  border-bottom: var(--ds-border-control);
  background-color: var(--ds-surface);
  background-image: var(--ds-grain);
}

.sheet-corner {
  display: flex;
  gap: 14px;
  align-items: center;
  font-size: var(--ds-text-sm);
}

.column {
  min-width: 0;
  min-height: 30px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-family: var(--ds-font-display);
  font-stretch: var(--ds-width-display);
  font-weight: var(--ds-weight-extrabold);
  line-height: 30px;
  text-align: center;
  white-space: nowrap;
}

button.column {
  cursor: pointer;
}

button.column:is(:hover, [aria-pressed='true']) {
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}

button.column[aria-pressed='true'] {
  color: var(--ds-pen);
}

.sorted {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--ds-gap-group);
  align-items: center;
  margin: 0;
  padding: 6px 0;
  border-bottom: var(--ds-border-rule);
  color: var(--ds-ink-2);
}

.sheet-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 40px;
  align-items: center;
  justify-content: space-between;
  padding: 22px 0 0;
}

.sheet-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 22px;
}

.column-fold {
  font-size: var(--ds-text-xs);
  text-align: center;
  white-space: nowrap;
}

.sheet-row {
  padding: 12px 0;
  border-bottom: var(--ds-border-rule);
}

@media (max-width: 1180px) {
  .sheet-head .sheet-cells {
    display: none;
  }

  .sheet-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
  }

  .sheet-cells {
    grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
    gap: 13px 11px;
  }
}
</style>

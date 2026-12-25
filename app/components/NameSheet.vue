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
      <!-- Agents choose endings with the list, which takes all of them at once. -->
      <div class="sheet-cells">
        <Button
          v-for="tld in layout.columns"
          :key="tld"
          class="column"
          data-agent-hidden
          :aria-label="`Leave out ${tld}`"
          :title="`Leave out ${tld}`"
          :disabled="endings.length === 1"
          :style="{ fontSize: getStampFontSize(tld) }"
          @click="leaveOut(tld)"
        >
          {{ tld }}
        </Button>
        <span v-for="fold in layout.folds" :key="fold.key" class="column-fold tt-caps">
          {{ fold.label }} {{ fold.tlds.length }}
        </span>
      </div>
    </div>

    <SheetPreview v-if="blocks.length === 0" :session="session" />
    <template v-for="block in topBlocks" v-else :key="block.id">
      <NameRow v-if="block.kind === 'name'" :session="session" :label="block.label" />
      <SuggestedNames v-else :session="session" :block="block" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { toast } from '@ui-sdk/vue/toast'
import type { PageSession } from '~/composables/useSearchSession'
import { isPanelOpen, togglePanel } from '~/utils/panel'
import { getStampFontSize } from '~/utils/sheetColumns'

const props = defineProps<{ session: PageSession }>()

const { blocks, layout } = props.session.sheet
const { endings } = props.session.form
const { state } = props.session

// Names like another one stand under the row of that name.
const topBlocks = computed(() => blocks.value.filter(block => block.kind === 'name' || !block.like))

const columnWidths = computed(
  // Not wider, or a few endings would stretch the pen marks.
  () => `repeat(${layout.value.columns.length}, minmax(0, 92px)) ${layout.value.folds.map(() => '84px').join(' ')}`,
)

const leaveOut = (tld: string) => {
  const before = endings.value
  endings.value = before.filter(ending => ending !== tld)
  toast(`${tld} is left out`, {
    action: { label: 'Undo', onAction: () => (endings.value = before) },
  })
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
  line-height: 1.1;
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
}

.column:hover:not(:disabled) {
  text-decoration: line-through;
  text-decoration-color: var(--ds-pencil);
  text-decoration-thickness: 1.5px;
}

.column:disabled {
  cursor: default;
}

.column-fold {
  font-size: var(--ds-text-xs);
  text-align: center;
  white-space: nowrap;
}

/* Guide holes, as on the edge of a loom card. They mean nothing, so they stay faint. */
.sheet-row {
  position: relative;
  padding: 12px 0;
  border-bottom: var(--ds-border-rule);
}

.sheet-row::before,
.sheet-row::after {
  content: '';
  position: absolute;
  top: 50%;
  left: -17px;
  width: 9px;
  height: 9px;
  margin-top: -4.5px;
  border-radius: 50%;
  background: var(--ds-rule);
  box-shadow: inset 0 1.5px 0 var(--ds-pencil);
}

.sheet-row::after {
  right: -17px;
  left: auto;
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

@media (max-width: 640px) {
  .sheet-row::before,
  .sheet-row::after {
    left: -13px;
    width: 7px;
    height: 7px;
  }

  .sheet-row::after {
    right: -13px;
    left: auto;
  }
}
</style>

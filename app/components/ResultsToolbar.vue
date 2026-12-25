<template>
  <Toolbar class="toolbar" aria-label="Result filters">
    <div class="toolbar-filter">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" />
      </svg>
      <ToolbarInput>
        <template #render="{ props: item }">
          <Input
            v-bind="item"
            v-model="search"
            type="search"
            class="mono"
            aria-label="Filter the results"
            placeholder="Filter, for example .de"
            autocomplete="off"
            spellcheck="false"
          />
        </template>
      </ToolbarInput>
    </div>
    <SegmentedControl v-if="filterOptions.length > 2" v-model="filter" class="segmented" aria-label="Show endings">
      <SegmentedControlItem v-for="option in filterOptions" :key="option.value" class="segment" :value="option.value">
        {{ option.label }} <span>{{ option.count }}</span>
      </SegmentedControlItem>
    </SegmentedControl>
    <ToolbarButton v-if="isFiltered" class="tt-link" @click="clearFilters">clear filter</ToolbarButton>
  </Toolbar>
</template>

<script setup lang="ts">
import type { ResultView } from '~/composables/useResultView'

const props = defineProps<{ view: ResultView }>()

const { search, filter, filterOptions, isFiltered, clearFilters } = props.view
</script>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  margin: 2px 0 12px;
}

.toolbar-filter {
  position: relative;
  flex: 0 1 260px;
}

.toolbar-filter svg {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--tt-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  transform: translateY(-50%);
}

.toolbar-filter input {
  width: 100%;
  height: 38px;
  padding: 0 12px 0 34px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.875rem;
}

.toolbar-filter input:focus {
  outline: 2px solid var(--tt-biro);
  outline-offset: 2px;
}

/* Joined boxes, like tabs cut into the edge of a catalog. */
.segmented {
  display: inline-flex;
}

.segmented :deep(.segment) {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 38px;
  padding: 0 12px;
  border: 1.5px solid var(--tt-ink);
  color: var(--tt-ink);
  background: transparent;
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  cursor: pointer;
}

.segmented :deep(.segment:not(:first-of-type)) {
  margin-left: -1.5px;
}

.segmented :deep(.segment:first-of-type) {
  border-radius: var(--tt-radius) 0 0 var(--tt-radius);
}

.segmented :deep(.segment:last-of-type) {
  border-radius: 0 var(--tt-radius) var(--tt-radius) 0;
}

.segmented :deep(.segment span) {
  color: var(--tt-ink-3);
  font-variant-numeric: tabular-nums;
}

.segmented :deep(.segment[data-checked]) {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.segmented :deep(.segment[data-checked] span) {
  color: var(--tt-paper);
  opacity: 0.7;
}
</style>

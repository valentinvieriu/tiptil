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
            class="tt-input mono"
            aria-label="Filter the results"
            placeholder="Filter, for example .de"
            autocomplete="off"
            spellcheck="false"
          />
        </template>
      </ToolbarInput>
    </div>
    <SegmentedControl v-if="filterOptions.length > 2" v-model="filter" class="tt-segments" aria-label="Show endings">
      <SegmentedControlItem v-for="option in filterOptions" :key="option.value" :value="option.value">
        {{ option.label }} <span class="count">{{ option.count }}</span>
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
  stroke: var(--ds-ink-1);
  stroke-width: 1.6;
  stroke-linecap: round;
  transform: translateY(-50%);
}

.toolbar-filter input {
  padding-left: 34px;
}

.count {
  color: var(--ds-ink-3);
  font-variant-numeric: tabular-nums;
}

[data-checked] > .count {
  color: inherit;
  opacity: 0.7;
}
</style>

<template>
  <!-- The marks as they look on the sheet, each with its name. -->
  <ul class="marks tt-caps" aria-label="What the marks mean">
    <li v-for="(tone, index) in tones" :key="tone">
      <span v-if="tone === 'skipped'" class="missing" aria-hidden="true"></span>
      <span v-else class="mark" :class="getMarkLook(tone)" aria-hidden="true">
        <CatalogMark :tone="tone" :variant="index" still class="mark-pen" />
      </span>
      {{ TONE_LABELS[tone] }}
    </li>
  </ul>
</template>

<script setup lang="ts">
import { TONE_LABELS, getMarkLook, type ResultTone } from '~/utils/resultPresentation'

defineProps<{ tones: (ResultTone | 'skipped')[] }>()
</script>

<style scoped>
.marks {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 28px;
  margin: 0;
  padding: 0;
  font-size: var(--ds-text-sm);
  list-style: none;
}

.marks li {
  display: inline-flex;
  gap: var(--ds-gap-group);
  align-items: center;
}

.missing {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ds-pencil);
}

.mark {
  position: relative;
  width: 44px;
  height: 28px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  background-color: var(--ds-surface-raised);
}

.mark.unsure {
  border-style: dashed;
}

.mark.crossed {
  border-color: var(--ds-ink-3);
  background-color: var(--ds-surface);
  background-image: radial-gradient(var(--ds-halftone) 0.9px, transparent 1.2px);
  background-size: 4px 4px;
}

.mark-pen {
  --pen-width: 3.4;
  top: -15.8%;
  left: -12%;
  width: 124%;
  height: 131.6%;
}
</style>

<template>
  <ul class="key-guide-list" role="list">
    <li v-for="tone in GUIDE_TONES" :key="tone" class="key-guide-item">
      <span class="key-stamp" aria-hidden="true">
        <CatalogMark :tone="tone" still class="key-mark" />
      </span>
      <span class="key-guide-copy">
        <strong class="tt-caps">{{ TONE_LABELS[tone] }}</strong>
        <span>{{ TONE_HINTS[tone] }}</span>
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { GUIDE_TONES, TONE_HINTS, TONE_LABELS } from '~/utils/resultPresentation'
</script>

<style scoped>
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
  gap: var(--ds-gap-group);
  align-items: flex-start;
}

.key-stamp {
  position: relative;
  flex: 0 0 auto;
  width: 46px;
  height: 35px;
  margin: 6px 4px 0;
  border: var(--ds-border-control);
  border-radius: 2px;
  background: var(--ds-surface-raised);
}

.key-mark {
  --pen-width: 2.6;
  top: -15.8%;
  left: -12%;
  width: 124%;
  height: 131.6%;
}

.key-guide-copy {
  display: grid;
  gap: 1px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}

.key-guide-copy strong {
  color: var(--ds-ink-1);
  font-size: var(--ds-text-sm);
}
</style>

<template>
  <!-- Before the first search: the rows that a check would fill, and what the marks mean. -->
  <div>
    <div aria-hidden="true">
      <div v-for="(name, index) in names" :key="index" class="sheet-row sheet-grid preview" :class="{ idea: isIdea }">
        <span class="preview-name mono">{{ name }}</span>
        <div class="sheet-cells">
          <span v-for="tld in layout.columns" :key="tld" class="preview-stamp">
            <span :style="{ fontSize: getStampFontSize(tld) }">{{ tld }}</span>
          </span>
          <span v-for="fold in layout.folds" :key="fold.key" class="preview-stamp"></span>
        </div>
      </div>
      <div v-for="index in 3 - Math.min(names.length, 2)" :key="`blank-${index}`" class="sheet-row blank"></div>
    </div>

    <ul class="marks tt-caps" aria-label="What the marks mean">
      <li v-for="(tone, index) in MARKS" :key="tone">
        <span class="mark" :class="{ struck: index > 1 }" aria-hidden="true">
          <CatalogMark :tone="tone" :variant="index" still class="mark-pen" />
        </span>
        {{ TONE_LABELS[tone] }}
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { TONE_LABELS, type ResultTone } from '~/utils/resultPresentation'
import { getStampFontSize } from '~/utils/sheetColumns'

const props = defineProps<{ session: PageSession }>()

const MARKS: ResultTone[] = ['free', 'unclear', 'taken', 'forsale', 'parked']

const { layout } = props.session.sheet
const { isPhrase, joined, label } = props.session.form

const isIdea = computed(() => isPhrase.value && props.session.settings.isAssistantReady.value)
const names = computed(() => {
  if (isIdea.value) return ['first name', 'second name', 'third name']
  return isPhrase.value ? joined.value : [label.value || 'yourname']
})
</script>

<style scoped>
.preview {
  opacity: 0.62;
}

.preview-name {
  overflow: hidden;
  padding-right: 18px;
  color: var(--ds-ink-3);
  font-size: var(--ds-text-xl);
  line-height: 32px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview-stamp {
  display: grid;
  place-items: center;
  height: 36px;
  border: 1.5px solid var(--ds-ink-3);
  border-radius: var(--ds-radius-stamp);
  color: transparent;
  background: var(--ds-surface-raised);
  font-family: var(--ds-font-display);
  font-stretch: var(--ds-width-display);
  font-weight: var(--ds-weight-extrabold);
  line-height: 1;
}

.blank {
  height: 61px;
}

.marks {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 28px;
  margin: 22px 0 0;
  padding: 0;
  font-size: var(--ds-text-sm);
  list-style: none;
}

.marks li {
  display: inline-flex;
  gap: var(--ds-gap-group);
  align-items: center;
}

.mark {
  position: relative;
  width: 44px;
  height: 28px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  background-color: var(--ds-surface-raised);
}

.mark.struck {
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

@media (max-width: 1180px) {
  .preview-stamp {
    color: var(--ds-ink-3);
  }
}

@media (max-width: 640px) {
  /* A phone shows a few endings here; the rest would fill the screen. */
  .preview .sheet-cells > :nth-child(n + 11),
  .idea .sheet-cells > :nth-child(n + 6) {
    display: none;
  }
}
</style>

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

    <MarkLegend :tones="MARKS" class="preview-marks" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import type { ResultTone } from '~/utils/resultPresentation'
import { getStampFontSize } from '~/utils/sheetColumns'

const props = defineProps<{ session: PageSession }>()

// A long list would push the rest of the page out of view.
const MAX_ROWS = 6
const MARKS: ResultTone[] = ['free', 'unclear', 'taken', 'forsale', 'parked']

const { layout } = props.session.sheet
const { isPhrase, labels } = props.session.form

const isIdea = computed(() => isPhrase.value && props.session.settings.isAssistantReady.value)
const names = computed(() => {
  if (isIdea.value) return ['first name', 'second name', 'third name']
  return labels.value.length > 0 ? labels.value.slice(0, MAX_ROWS) : ['yourname']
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

.preview-marks {
  margin-top: 22px;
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

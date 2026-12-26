<template>
  <!-- One domain as a stamp. Pressing it shows what tiptil knows about the domain. -->
  <span
    v-if="tone === 'pending' || tone === 'skipped'"
    class="stamp"
    :class="tone"
    role="img"
    :aria-label="description"
    :data-domain="domain"
    :data-status="tone"
  >
    <span class="stamp-tld" :style="{ fontSize }">{{ tld }}</span>
  </span>
  <!-- An agent sees the stamps of the open name only. It opens a name by its button. -->
  <ToolbarButton
    v-else
    class="stamp"
    :class="[getMarkLook(tone), { saved: isSaved, shown: isShown }]"
    :data-agent-hidden="isOpen ? undefined : ''"
    :data-domain="domain"
    :data-status="tone"
    :aria-label="description"
    :aria-current="isShown || undefined"
    :title="description"
    @click="show"
  >
    <span class="stamp-tld" :style="{ fontSize }">{{ tld }}</span>
    <CatalogMark :key="tone" :tone="tone" :variant="variant" :still="tone === knownTone" class="stamp-mark" />
  </ToolbarButton>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { reveal } from '~/utils/jumpTo'
import { TONE_LABELS, getMarkLook } from '~/utils/resultPresentation'
import { getStampFontSize } from '~/utils/sheetColumns'

const props = defineProps<{
  session: PageSession
  label: string
  tld: string
}>()

const domain = computed(() => `${props.label}${props.tld}`)
const tone = computed(() => props.session.checks.getTone(domain.value))
// A row moves when the sheet is sorted. The pen draws only what is new.
const knownTone = tone.value
const isSaved = computed(() => props.session.shortlist.isSaved(domain.value))
const isOpen = computed(() => props.session.openName.value === props.label)
const isShown = computed(() => isOpen.value && props.session.selected.value === domain.value)

const description = computed(() => `${domain.value}, ${TONE_LABELS[tone.value]}${isSaved.value ? ', saved' : ''}`)
const fontSize = computed(() => getStampFontSize(props.tld))

// The same domain always gets the same pen stroke.
const variant = computed(() => Array.from(domain.value).reduce((sum, char) => sum + char.charCodeAt(0), 0))

const show = async () => {
  await props.session.showDomain(domain.value)
  // The stamps of a long row can be a screen away from the details.
  await reveal('domain-details')
}
</script>

<style scoped>
.stamp {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  height: 36px;
  padding: 0;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-ink-1);
  background-color: var(--ds-surface-raised);
  font-family: var(--ds-font-display);
  font-stretch: var(--ds-width-display);
  font-weight: var(--ds-weight-extrabold);
  line-height: 1;
  white-space: nowrap;
}

.stamp-mark {
  --pen-width: 3;
  top: -22%;
  left: -12%;
  width: 124%;
  height: 144%;
}

button.stamp {
  cursor: pointer;
}

button.stamp:hover {
  outline: 1.5px solid var(--ds-ink-1);
  outline-offset: 2px;
}

button.stamp.shown {
  outline: 2.5px solid var(--ds-ink-1);
  outline-offset: 2px;
}

button.stamp:focus-visible {
  outline: 2px solid var(--ds-focus);
  outline-offset: 4px;
}

/* Saved: filled in with the same pen. */
.stamp.saved {
  color: var(--ds-action-text);
  background: var(--ds-pen);
}

.stamp.pending {
  border-color: var(--ds-ink-3);
  color: var(--ds-ink-3);
}

.stamp.unsure {
  border-style: dashed;
}

/* Taken: halftone grey, struck in graphite, so it recedes. */
.stamp.crossed {
  border-color: var(--ds-ink-3);
  color: var(--ds-ink-3);
  background-color: var(--ds-surface);
  background-image: radial-gradient(var(--ds-halftone) 0.9px, transparent 1.2px);
  background-size: 4px 4px;
}

/* The dot needs the ending beside it wherever there is no column heading. */
.stamp.skipped {
  border-color: transparent;
  color: var(--ds-ink-3);
  background: none;
}

.stamp.skipped::after {
  content: '';
  position: absolute;
  bottom: 1px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ds-pencil);
}

/* The head of the column says which ending it is. */
@media (min-width: 1181px) {
  .in-columns > .stamp.crossed .stamp-tld,
  .in-columns > .stamp.skipped .stamp-tld {
    visibility: hidden;
  }

  .in-columns > .stamp.skipped::after {
    bottom: auto;
  }
}
</style>

<template>
  <Combobox
    v-model:open="isOpen"
    v-model:value="endings"
    v-model:query="query"
    multiple
    keep-query
    :items="ITEMS"
    presentation="auto"
    @open-change="handleOpenChange"
    @open-change-complete="open => open || button?.focus()"
  >
    <div>
      <ComboboxTrigger ref="trigger" class="tt-btn picker-toggle">
        choose endings
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
      </ComboboxTrigger>

      <ComboboxContent class="page-popup picker" :anchor="button" side="bottom" align="start" :side-offset="8">
        <div class="picker-top">
          <ComboboxInput
            :autofocus="!isTouch"
            class="picker-filter mono"
            aria-label="Filter endings"
            placeholder="Filter, for example .de"
            autocomplete="off"
            spellcheck="false"
          />
          <span class="picker-summary">{{ endings.length }} selected</span>
          <Button class="tt-link" :disabled="endings.length === 0" @click="endings = []">clear all</Button>
          <Button class="tt-btn tt-btn-sm picker-done" @click="isOpen = false">done</Button>
        </div>

        <ComboboxEmpty class="picker-empty">No endings match “{{ query }}”.</ComboboxEmpty>
        <ComboboxList class="picker-groups" aria-label="Endings">
          <ComboboxGroup v-for="group in TLD_GROUPS" :key="group.key" class="picker-group">
            <div class="picker-group-head">
              <span class="picker-letter" aria-hidden="true">{{ GROUP_LETTERS[group.key] }}</span>
              <ComboboxGroupLabel class="picker-group-name tt-caps">{{ group.label }}</ComboboxGroupLabel>
              <ComboboxSelectAll class="tt-link picker-all">all</ComboboxSelectAll>
              <span class="picker-group-blurb">{{ group.blurb }}</span>
            </div>
            <div class="picker-chips">
              <ComboboxItem v-for="tld in group.tlds" :key="tld" class="picker-chip mono" :value="tld" :label="tld">
                {{ tld }}
              </ComboboxItem>
            </div>
          </ComboboxGroup>
        </ComboboxList>
      </ComboboxContent>
    </div>
  </Combobox>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, type ComponentPublicInstance } from 'vue'
import { GROUP_LETTERS, TLD_GROUPS } from '~/utils/resultPresentation'

const endings = defineModel<string[]>({ required: true })
const query = ref('')
const isOpen = ref(false)

// The filter sits inside the popup, so the popup hangs from the button, and
// focus goes back there.
const trigger = useTemplateRef<ComponentPublicInstance>('trigger')
const button = computed(() => (trigger.value?.$el as HTMLButtonElement | undefined) ?? null)
// On a touch screen, focus in the filter would bring up the keyboard over the list.
const isTouch = ref(false)

const handleOpenChange = (open: boolean) => {
  if (!open) return
  query.value = ''
  isTouch.value = window.matchMedia('(pointer: coarse)').matches
}

// Also given as data, so an agent can read and choose endings while the list is closed.
const ITEMS = TLD_GROUPS.map(group => ({
  type: 'group' as const,
  label: group.label,
  items: group.tlds.map(tld => ({ value: tld, label: tld })),
}))
</script>

<!-- Not scoped: as a sheet, the library moves the filter into a header of its own. -->
<style>
.picker-toggle {
  width: 100%;
  min-height: 52px;
}

.picker-toggle svg {
  transition: transform 160ms ease;
}

.picker-toggle[data-open] svg {
  transform: rotate(180deg);
}

.picker {
  display: flex;
  flex-direction: column;
  width: min(520px, calc(100vw - 24px));
  max-height: min(560px, var(--available-height, 560px));
  overflow: hidden;
  padding: 0;
  color: var(--tt-ink);
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius-panel);
  background: var(--tt-paper-hi);
}

.picker-top {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  align-items: center;
  padding: 12px 14px;
  border-bottom: 1.5px solid var(--tt-ink);
}

.picker-filter {
  flex: 1 1 160px;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper);
  font-size: 0.875rem;
}

.picker-filter:focus {
  outline: 2px solid var(--tt-biro);
  outline-offset: 2px;
}

.picker-summary {
  color: var(--tt-ink-2);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.picker-groups {
  min-height: 0;
  overflow-y: auto;
  padding: 2px 14px 14px;
  overscroll-behavior: contain;
}

.picker-group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  align-items: center;
  padding: 14px 0 10px;
}

.picker-group-blurb {
  width: 100%;
  color: var(--tt-ink-2);
  font-size: 0.8rem;
}

.picker-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.picker-chip {
  min-width: 52px;
  height: 30px;
  padding: 0 9px;
  border: 1.2px solid var(--tt-ink-3);
  border-radius: 4px;
  color: var(--tt-ink-2);
  background: transparent;
  font-size: 0.8rem;
  cursor: pointer;
  transition:
    color 140ms ease,
    background-color 140ms ease,
    border-color 140ms ease;
}

.picker-chip:hover {
  border-color: var(--tt-ink);
  color: var(--tt-ink);
}

.picker-letter {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid var(--tt-red);
  border-radius: 3px;
  color: var(--tt-red-ink);
  font-family: var(--tt-display);
  font-size: 0.85rem;
  font-stretch: 70%;
  font-weight: 850;
}

.picker-group {
  padding-bottom: 12px;
}

.picker-group + .picker-group {
  border-top: 1px solid var(--tt-hair);
}

.picker-group-name {
  font-size: 0.95rem;
}

.picker-all {
  margin-left: auto;
}

.picker-chip {
  display: inline-grid;
  place-items: center;
}

.picker-chip[data-selected] {
  border-color: var(--tt-ink);
  color: var(--tt-paper);
  background: var(--tt-ink);
}

/* The keyboard's place in the list. Focus itself stays in the filter. */
.picker[data-modality='keyboard'] :is(.picker-chip, .picker-all)[data-highlighted] {
  outline: 2px solid var(--tt-biro);
  outline-offset: 2px;
}

.picker-empty:not(:empty) {
  margin: 12px 14px;
  color: var(--tt-ink-2);
  font-size: 0.875rem;
}

/* Above its button, the filter would move each time the list gets shorter. */
.picker[data-side='top'] {
  height: min(560px, var(--available-height, 560px));
}

/* On a small touch screen the list comes up as a sheet, with its own way out. */
.picker[data-presentation='sheet'] {
  width: 100%;
  height: 72vh;
}

.picker [data-slot='combobox-header'] {
  padding: 14px 14px 0;
}

.picker [data-slot='combobox-header'] .picker-filter {
  width: 100%;
  height: 44px;
  font-size: 1rem;
}

.picker-done {
  display: none;
}

.picker[data-presentation='sheet'] .picker-done {
  display: inline-flex;
  margin-left: auto;
}
</style>

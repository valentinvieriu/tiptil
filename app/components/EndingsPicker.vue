<template>
  <div class="endings-top">
    <Input
      v-model="query"
      type="search"
      class="tt-input endings-filter mono"
      aria-label="Filter endings"
      placeholder="Filter, for example .de"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
    <span class="endings-count">{{ endings.length }} selected</span>
    <Button class="tt-link endings-clear" :disabled="endings.length === 0" @click="endings = []">clear all</Button>
  </div>

  <!-- A whole group in one press. -->
  <div class="endings-groups">
    <Toggle
      v-for="group in TLD_GROUPS"
      :key="group.key"
      class="tt-btn tt-btn-sm"
      :pressed="hasAll(group)"
      :aria-label="group.label"
      @pressed-change="pressed => setGroup(group, pressed)"
    >
      all {{ group.tlds.length }} {{ group.label }}
    </Toggle>
  </div>

  <p v-if="groups.length === 0" class="endings-empty" role="status">No endings match “{{ query }}”.</p>
  <Listbox v-model:value="chosen" multiple orientation="horizontal" class="endings-list" aria-label="Chosen endings">
    <ListboxGroup v-for="group in groups" :key="group.key" class="endings-group">
      <div class="endings-group-head">
        <span class="endings-letter" aria-hidden="true">{{ GROUP_LETTERS[group.key] }}</span>
        <ListboxGroupLabel class="tt-caps">{{ group.label }}</ListboxGroupLabel>
      </div>
      <p class="endings-blurb">{{ group.blurb }}</p>
      <div class="endings-chips">
        <ListboxItem v-for="tld in group.shown" :key="tld" :value="tld" :label="tld" class="ending mono">
          {{ tld }}
        </ListboxItem>
      </div>
    </ListboxGroup>
  </Listbox>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { GROUP_LETTERS, TLD_GROUPS, type TldGroup } from '~/utils/resultPresentation'

const endings = defineModel<string[]>({ required: true })
const query = ref('')

const groups = computed(() => {
  const text = query.value.trim().toLowerCase()
  return TLD_GROUPS.map(group => ({ ...group, shown: group.tlds.filter(tld => tld.includes(text)) })).filter(
    group => group.shown.length > 0,
  )
})

// The list knows only the endings that match the filter, so the others are kept here.
const shown = computed(() => new Set(groups.value.flatMap(group => group.shown)))
const chosen = computed({
  get: () => endings.value.filter(tld => shown.value.has(tld)),
  set: tlds => (endings.value = [...endings.value.filter(tld => !shown.value.has(tld)), ...tlds]),
})

const hasAll = (group: TldGroup) => group.tlds.every(tld => endings.value.includes(tld))
const setGroup = (group: TldGroup, pressed: boolean) => {
  const others = endings.value.filter(tld => !group.tlds.includes(tld))
  endings.value = pressed ? [...others, ...group.tlds] : others
}
</script>

<style scoped>
/* Stays on top of the list, over the panel's own padding. */
.endings-top {
  position: sticky;
  top: -20px;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline) var(--ds-gap-group);
  align-items: center;
  margin: -20px -22px 0;
  padding: 16px 22px 12px;
  background: var(--ds-surface-raised);
}

.endings-filter {
  flex: 1 1 100%;
  background: var(--ds-surface);
}

.endings-count {
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.endings-clear {
  margin-left: auto;
}

.endings-groups {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline);
  padding-bottom: 16px;
  border-bottom: var(--ds-border-rule);
}

.endings-groups [data-pressed] {
  color: var(--ds-action-text);
  background: var(--ds-action-bg);
}

.endings-empty {
  color: var(--ds-ink-2);
}

.endings-group {
  padding: 18px 0;
}

.endings-group + .endings-group {
  border-top: var(--ds-border-rule);
}

.endings-group-head {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
}

.endings-letter {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid var(--ds-spot);
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-danger);
  font-family: var(--ds-font-display);
  font-size: var(--ds-text-sm);
  font-stretch: var(--ds-width-label);
  font-weight: var(--ds-weight-black);
}

.endings-blurb {
  margin: 4px 0 10px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.endings-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-field);
}

.ending {
  display: inline-grid;
  place-items: center;
  min-width: 52px;
  height: 32px;
  padding: 0 9px;
  border: 1.2px solid var(--ds-ink-3);
  border-radius: var(--ds-radius-chip);
  color: var(--ds-ink-2);
  font-size: var(--ds-text-xs);
  cursor: pointer;
}

.ending:hover {
  border-color: var(--ds-ink-1);
  color: var(--ds-ink-1);
}

.ending[data-selected] {
  border-color: var(--ds-ink-1);
  color: var(--ds-action-text);
  background: var(--ds-action-bg);
}

@media (pointer: coarse) {
  .ending {
    height: 40px;
  }
}
</style>

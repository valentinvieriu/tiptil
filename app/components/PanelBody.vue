<template>
  <header class="panel-head">
    <DrawerTitle class="panel-title tt-display">{{ TITLES[view.name] }}</DrawerTitle>
    <DrawerClose class="panel-close" aria-label="close the panel">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
    </DrawerClose>
  </header>
  <div class="panel-scroll">
    <EndingsPicker v-if="view.name === 'endings'" v-model="endings" />
    <SavedList v-else-if="view.name === 'saved'" :session="session" />
    <HowItWorks v-else-if="view.name === 'how'" />
    <template v-else-if="view.name === 'thoughts'">
      <section v-for="(run, index) in thoughtful" :key="index" class="thoughts">
        <h3 v-if="thoughtful.length > 1" class="tt-caps">{{ run.asked }}</h3>
        <p>{{ run.thoughts }}</p>
      </section>
    </template>
    <SettingsForm v-else />
  </div>
  <!-- The panel can cover the page's own button. -->
  <footer v-if="view.name === 'endings' && (remaining > 0 || skipped > 0)" class="panel-foot">
    <Button class="tt-btn tt-btn-ink" data-agent-hidden @click="remaining ? session.finishSearch() : rerun()">
      <template v-if="remaining">look up {{ remaining }} more {{ remaining === 1 ? 'domain' : 'domains' }}</template>
      <template v-else>look up {{ skipped }} more {{ skipped === 1 ? 'ending' : 'endings' }}</template>
    </Button>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import type { PanelView } from '~/utils/panel'

const props = defineProps<{
  view: PanelView
  session: PageSession
}>()

const { endings } = props.session.form
const { skipped, rerun, isChecking, unchecked, searched } = props.session
const remaining = computed(() => (searched.value.length > 1 && !isChecking.value ? unchecked.value : 0))

// Each request to the AI model, oldest first.
const thoughtful = computed(() => {
  if (props.view.name !== 'thoughts') return []
  const { earlier = [], run } = props.view.block
  return [...earlier, ...(run ? [run] : [])].filter(({ thoughts }) => thoughts.trim())
})

const TITLES = {
  settings: 'Settings',
  how: 'How tiptil checks',
  endings: 'Endings',
  saved: 'Saved',
  thoughts: 'What it thought',
}
</script>

<style scoped>
.panel-head {
  display: flex;
  flex: none;
  gap: var(--ds-gap-group);
  align-items: center;
  justify-content: space-between;
  min-height: 62px;
  padding: 10px 12px 10px 22px;
  border-bottom: var(--ds-border-panel);
}

.panel-title {
  min-width: 0;
  margin: 0;
  font-size: var(--ds-text-3xl);
}

.panel-close {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-control);
  color: var(--ds-ink-1);
  background: none;
  cursor: pointer;
}

.panel-close:hover {
  background: var(--ds-surface-soft);
}

.panel-close svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}

.thoughts + .thoughts {
  margin-top: 22px;
  padding-top: 18px;
  border-top: var(--ds-border-rule);
}

.thoughts h3 {
  margin: 0 0 8px;
  font-size: var(--ds-text-sm);
}

.thoughts p {
  margin: 0;
  color: var(--ds-ink-2);
  line-height: var(--ds-leading-normal);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.panel-foot {
  flex: none;
  padding: 12px 22px;
  border-top: var(--ds-border-panel);
}

.panel-foot .tt-btn {
  width: 100%;
}

.panel-scroll {
  flex: 1;
  min-height: 0;
  padding: 20px 22px 32px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>

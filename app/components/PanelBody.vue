<template>
  <header class="panel-head">
    <DrawerTitle class="panel-title" :class="title.look">{{ title.text }}</DrawerTitle>
    <DrawerClose class="panel-close" aria-label="close the panel">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
    </DrawerClose>
  </header>
  <div class="panel-scroll">
    <DomainDetails v-if="view.name === 'domain'" :key="view.domain" :session="session" :domain="view.domain" />
    <EndingsPicker v-else-if="view.name === 'endings'" v-model="endings" />
    <HowItWorks v-else-if="view.name === 'how'" />
    <p v-else-if="view.name === 'thoughts'" class="thoughts">{{ view.block.run?.thoughts }}</p>
    <SettingsForm v-else />
  </div>
  <!-- The panel can cover the page's own button. -->
  <footer v-if="view.name === 'endings' && skipped > 0" class="panel-foot">
    <Button class="tt-btn tt-btn-ink" data-agent-hidden @click="rerun()">
      check {{ skipped }} more {{ skipped === 1 ? 'ending' : 'endings' }}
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
const { skipped, rerun } = props.session

const TITLES = {
  settings: 'Settings',
  how: 'How tiptil checks',
  endings: 'Endings',
  thoughts: 'What it thought',
}

const title = computed(() =>
  props.view.name === 'domain'
    ? { text: props.view.domain, look: 'mono' }
    : { text: TITLES[props.view.name], look: 'tt-display' },
)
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

.panel-title.mono {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
  overflow-wrap: anywhere;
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

.thoughts {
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

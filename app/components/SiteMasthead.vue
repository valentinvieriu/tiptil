<template>
  <header class="masthead">
    <a href="/" class="brand" aria-label="tiptil, start over" @click="startOver">
      <TiptilMark class="brand-mark" />
    </a>
    <nav class="topnav" aria-label="Page">
      <Button
        v-for="link in links"
        :key="link.name"
        class="topnav-link"
        :aria-expanded="isPanelOpen(link)"
        @click="togglePanel(link)"
      >
        {{ link.label }}
        <span v-if="link.name === 'saved'" class="count">{{ savedCount }}</span>
      </Button>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { isPanelOpen, togglePanel } from '~/utils/panel'

const props = defineProps<{ savedCount: number }>()
const emit = defineEmits<{ 'start-over': [] }>()

const LINKS = [
  { name: 'how', label: 'How it works' },
  { name: 'settings', label: 'Settings' },
] as const

const links = computed(() => (props.savedCount > 0 ? [{ name: 'saved', label: 'Saved' } as const, ...LINKS] : LINKS))

const startOver = (event: MouseEvent) => {
  // With a modifier key, the browser opens a new tab.
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  emit('start-over')
}
</script>

<style scoped>
/* Masthead: the catalog's cover strip, closed by the printer's red rule. */
.masthead {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  align-items: center;
  justify-content: space-between;
  padding: 20px 0 8px;
  border-bottom: 2px solid var(--ds-spot);
}

.brand {
  display: block;
  color: var(--ds-ink-1);
  text-decoration: none;
}

.brand-mark {
  font-size: 3.1rem;
}

.topnav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  align-items: center;
}

.topnav-link {
  display: inline-flex;
  gap: var(--ds-gap-field);
  align-items: center;
  min-height: 36px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-family: var(--ds-font-display);
  font-size: var(--ds-text-sm);
  font-stretch: var(--ds-width-label);
  font-weight: var(--ds-weight-bold);
  letter-spacing: var(--ds-tracking-label);
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
}

.topnav-link:is(:hover, [aria-expanded='true']) {
  text-decoration: underline;
  text-decoration-thickness: 1.5px;
  text-underline-offset: 4px;
}

.count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-action-text);
  background: var(--ds-pen);
  font-size: var(--ds-text-xs);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 640px) {
  .masthead {
    padding-top: 16px;
  }

  .brand-mark {
    font-size: 2.9rem;
  }

  .topnav {
    gap: 0 16px;
  }

  .topnav-link {
    min-height: 44px;
  }
}
</style>

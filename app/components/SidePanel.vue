<template>
  <!-- Lies over the page, which does not move. On a wide screen the page stays in
       use, so the visitor can go from mark to mark, and the panel's width can change. -->
  <Drawer :open="view !== null" :side="side" :modal="!isWide" close-on-outside-press @open-change="handleOpenChange">
    <DrawerBackdrop v-if="!isWide" class="page-backdrop" />
    <DrawerContent ref="content" class="drawer" :class="{ wide: isWide }" initial-focus="content">
      <Resizable v-if="isWide && shown" class="drawer-sizer" auto-save-id="tiptil:panel">
        <ResizablePanel id="page-side" />
        <ResizableHandle class="drawer-handle" aria-label="Resize the panel" data-drawer-no-drag />
        <ResizablePanel id="panel" :default-size="50" :min-size="40" class="drawer-sheet" data-drawer-no-drag>
          <PanelBody :view="shown" :session="session" />
        </ResizablePanel>
      </Resizable>
      <PanelBody v-else-if="shown" :view="shown" :session="session" />
    </DrawerContent>
  </Drawer>
</template>

<script setup lang="ts">
import { matchesSheet } from '@ui-sdk/core'
import type { DialogOpenChangeDetails } from '@ui-sdk/vue/dialog'
import type { DrawerOpenChangeReason } from '@ui-sdk/vue/drawer'
import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { closePanel, panelView as view, type PanelView } from '~/utils/panel'

defineProps<{ session: PageSession }>()

// Narrower than this, the panel would cover most of the page.
const WIDE = '(min-width: 1000px)'

const isWide = ref(false)
const side = ref<'bottom' | 'right'>('right')
// Kept while the panel closes, so that it does not empty on the way out.
const shown = shallowRef<PanelView | null>(null)

let wide: MediaQueryList | undefined
const readScreen = () => {
  isWide.value = wide?.matches ?? false
  side.value = matchesSheet() ? 'bottom' : 'right'
}
onMounted(() => {
  wide = window.matchMedia(WIDE)
  readScreen()
  wide.addEventListener('change', readScreen)
})
onUnmounted(() => {
  wide?.removeEventListener('change', readScreen)
  closePanel()
})

watch(view, now => now && (shown.value = now))

const handleOpenChange = (open: boolean, details: DialogOpenChangeDetails<DrawerOpenChangeReason>) => {
  // A press on a control does what the control says. It can show something else here.
  const target = details.event?.target
  const isOnControl = target instanceof Element && target.closest('button, a, input, textarea, [role="option"]')
  if (details.reason === 'outside-press' && isOnControl) details.cancel()
  else if (!open) closePanel()
}
</script>

<!-- Not scoped: the parts come from the library. -->
<style>
.drawer {
  display: flex;
  flex-direction: column;
  color: var(--ds-ink-1);
  background: var(--ds-surface-raised);
}

.drawer:focus,
.drawer:focus-visible {
  outline: none;
}

.drawer[data-side='right'] {
  width: min(480px, calc(100vw - 40px));
  height: 100dvh;
  border-left: var(--ds-border-panel);
}

.drawer[data-side='bottom'] {
  width: 100%;
  max-height: 86dvh;
  border-top: var(--ds-border-panel);
  border-radius: var(--ds-radius-panel) var(--ds-radius-panel) 0 0;
}

/* The part that the panel can grow into is empty. Presses there reach the page. */
.drawer.wide {
  width: min(900px, 80vw);
  border-left: 0;
  background: none;
  pointer-events: none;
}

.drawer-sizer {
  height: 100%;
}

.drawer-handle {
  position: relative;
  width: 2px;
  background: var(--ds-action-bg);
  pointer-events: auto;
}

.drawer-handle::after {
  content: '';
  position: absolute;
  top: calc(50% - 22px);
  left: -4px;
  width: 10px;
  height: 44px;
  border: var(--ds-border-panel);
  border-radius: var(--ds-radius-control);
  background: var(--ds-surface-raised);
}

.drawer-handle:is([data-hovering], [data-dragging])::after {
  background: var(--ds-action-bg);
}

.drawer-sheet {
  display: flex;
  flex-direction: column;
  background: var(--ds-surface-raised);
  pointer-events: auto;
}
</style>

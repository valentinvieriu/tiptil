<template>
  <!-- Lies over the page, which does not move. On a wide screen the page beside it stays in use. -->
  <Drawer :open="view !== null" :side="side" :modal="!isWide" close-on-outside-press @open-change="handleOpenChange">
    <DrawerBackdrop v-if="!isWide" class="page-backdrop" />
    <DrawerContent class="drawer" initial-focus="content">
      <PanelBody v-if="shown" :view="shown" :session="session" />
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

const props = defineProps<{ session: PageSession }>()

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

// The library closes the panel only while the focus is in it. Beside a panel the
// page is in use, so the focus can be anywhere.
const closeOnEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented || !view.value) return
  const isElsewhere = !document.activeElement?.closest('.drawer')
  if (isElsewhere && !props.session.lookups.pending.value) closePanel()
}

onMounted(() => {
  wide = window.matchMedia(WIDE)
  readScreen()
  wide.addEventListener('change', readScreen)
  document.addEventListener('keydown', closeOnEscape)
})
onUnmounted(() => {
  wide?.removeEventListener('change', readScreen)
  document.removeEventListener('keydown', closeOnEscape)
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
</style>

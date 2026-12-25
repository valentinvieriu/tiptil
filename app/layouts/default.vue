<template>
  <div class="app-shell">
    <NuxtPage />

    <Tooltip :controller="hint">
      <TooltipContent v-slot="{ state }" class="page-hint">{{ state.payload }}</TooltipContent>
    </Tooltip>

    <ToastRegion class="toasts">
      <Toast class="toast">
        <ToastTitle class="toast-title" />
        <ToastAction class="tt-link" />
        <ToastClose class="toast-close" aria-label="Close">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </ToastClose>
      </Toast>
    </ToastRegion>
  </div>
</template>

<script setup lang="ts">
import { hint } from '~/utils/hint'
</script>

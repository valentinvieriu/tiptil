<template>
  <TooltipTrigger :controller="hint" :payload="text">
    <template #render="{ props: trigger }">
      <slot :props="trigger" />
    </template>
  </TooltipTrigger>
</template>

<script setup lang="ts">
import { hint } from '~/utils/hint'

// Explains a control on hover and keyboard focus. Bind the slot's props to it:
// <PageHint text="…" v-slot="{ props }"><Button v-bind="props" /></PageHint>
defineProps<{ text: string }>()
</script>

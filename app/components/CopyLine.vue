<template>
  <div class="copy-line">
    <code class="mono">{{ text }}</code>
    <Button class="tt-link" :aria-label="label" @click="copy">copy</Button>
  </div>
</template>

<script setup lang="ts">
import { toast } from '@ui-sdk/vue/toast'

const props = defineProps<{ text: string; label: string }>()

const copy = async () => {
  try {
    await navigator.clipboard.writeText(props.text)
    toast('Copied')
  } catch {
    toast.error('The browser did not allow the copy.')
  }
}
</script>

<style scoped>
.copy-line {
  display: flex;
  gap: var(--ds-gap-group);
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding: 6px 12px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-note);
  color: var(--ds-ink-1);
  background: var(--ds-surface-raised);
}

.copy-line code {
  min-width: 0;
  font-size: var(--ds-text-xs);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>

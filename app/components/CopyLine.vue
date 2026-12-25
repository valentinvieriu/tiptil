<template>
  <div class="copy-line">
    <code class="mono">{{ text }}</code>
    <Button class="tt-link" @click="copy">copy</Button>
  </div>
</template>

<script setup lang="ts">
import { toast } from '@ui-sdk/vue/toast'

const props = defineProps<{ text: string }>()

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
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding: 6px 12px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 8px;
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
}

.copy-line code {
  overflow-x: auto;
  font-size: 0.82rem;
  white-space: nowrap;
}
</style>

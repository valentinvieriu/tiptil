<template>
  <div class="notice" :class="tone">
    <p><slot /></p>
    <slot name="action" />
  </div>
</template>

<script setup lang="ts">
defineProps<{ tone?: 'warn' | 'danger' }>()
</script>

<style scoped>
.notice {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
  padding: 10px 14px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 8px;
  color: var(--tt-ink-2);
  background: var(--tt-paper-hi);
  font-size: 0.875rem;
}

.notice p {
  margin: 0;
}

.notice :deep(strong) {
  color: var(--tt-ink);
}

.notice.warn {
  border-style: dashed;
}

.notice.danger {
  border-color: var(--tt-red-ink);
}

.notice.danger :deep(strong) {
  color: var(--tt-red-ink);
}
</style>

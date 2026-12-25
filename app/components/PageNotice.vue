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
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-note);
  color: var(--ds-ink-2);
  background: var(--ds-surface-raised);
  font-size: var(--ds-text-sm);
}

.notice p {
  margin: 0;
}

.notice :deep(strong) {
  color: var(--ds-ink-1);
}

.notice.warn {
  border-style: dashed;
}

.notice.danger {
  border-color: var(--ds-danger);
}

.notice.danger :deep(strong) {
  color: var(--ds-danger);
}
</style>

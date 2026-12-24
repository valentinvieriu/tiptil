<template>
  <section class="none-free">
    <p class="none-free-title tt-display">Nothing looks free for “{{ label }}” with these endings.</p>
    <p class="none-free-body">Try one of these names, or choose more endings.</p>
    <div class="variations">
      <Button
        v-for="variation in variations"
        :key="variation"
        class="variation mono"
        :aria-label="`try ${variation}`"
        @click="run(variation)"
      >
        {{ variation }}
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  run: (name: string) => Promise<void>
}>()

const variations = computed(() =>
  [`get${props.label}`, `${props.label}hq`, `${props.label}app`, `try${props.label}`, `${props.label}-co`].filter(
    candidate => candidate.length <= 63,
  ),
)
</script>

<style scoped>
/* No free names */
.none-free {
  margin-top: 42px;
  padding: 20px 22px;
  border: 2px dashed var(--tt-ink);
  border-radius: var(--tt-radius-panel);
}

.none-free-title {
  margin: 0;
  font-size: 1.6rem;
  line-height: 0.95;
}

.none-free-body {
  margin: 8px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.9rem;
}

.variations {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.variation {
  height: 32px;
  padding: 0 12px;
  border: 1.5px solid var(--tt-ink);
  border-radius: 4px;
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: 0.85rem;
  cursor: pointer;
  transition: box-shadow 140ms ease;
}

.variation:hover {
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper-hi),
    inset 0 0 0 2.5px var(--tt-ink);
}
</style>

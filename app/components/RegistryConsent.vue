<template>
  <div
    class="consent"
    :class="{ 'consent-row': single }"
    role="alertdialog"
    :aria-labelledby="titleId"
    :aria-describedby="bodyId"
    @keydown.esc.stop="emit('cancel')"
  >
    <div>
      <p :id="titleId" class="consent-title tt-display">
        {{ single ? `ask the ${ending} registry?` : 'ask the registries?' }}
      </p>
      <p :id="bodyId" class="consent-body">
        <template v-if="single">
          Your browser sends <span class="mono">{{ single }}</span> to the registry (RDAP), the company that runs
          {{ ending }}. The registry can record the domain, your IP address, and the time.
        </template>
        <template v-else>
          Your browser sends each of these {{ freeCount + unsureCount }} domains{{ mix }} to the registry of its ending
          (RDAP). A registry is the company that runs an ending, such as .com. Each registry can record the domain, your
          IP address, and the time.
        </template>
        If you agree, tiptil will not ask again on this device.
      </p>
    </div>
    <div class="consent-actions">
      <button type="button" class="tt-btn tt-btn-ink tt-btn-sm" data-consent-confirm @click="emit('confirm')">
        {{ single ? 'ask the registry' : 'ask the registries' }}
      </button>
      <button type="button" class="tt-link" @click="emit('cancel')">not now</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getDomainTld } from '~/utils/resultPresentation'

// Asking a registry reveals the name, so this box says what is revealed, and
// nothing is sent before the visitor agrees.
const props = withDefaults(
  defineProps<{
    // One domain, asked from its own row. Leave out for a batch.
    single?: string
    freeCount?: number
    unsureCount?: number
  }>(),
  { single: undefined, freeCount: 0, unsureCount: 0 },
)

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const titleId = computed(() => `consent-title-${props.single ?? 'batch'}`)
const bodyId = computed(() => `consent-body-${props.single ?? 'batch'}`)
const ending = computed(() => (props.single ? getDomainTld(props.single) : ''))
const mix = computed(() =>
  props.freeCount && props.unsureCount ? ` (${props.freeCount} likely free, ${props.unsureCount} unsure)` : '',
)
</script>

<style scoped>
.consent {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px 24px;
  align-items: center;
  margin: 14px 0;
  padding: 16px 18px;
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius-panel);
  background: var(--tt-paper-hi);
}

.consent-row {
  margin: 0 0 14px 104px;
}

.consent-title {
  margin: 0;
  font-size: 1.45rem;
}

.consent-body {
  max-width: 62ch;
  margin: 6px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.86rem;
  line-height: 1.55;
}

.consent-actions {
  display: flex;
  gap: 14px;
  align-items: center;
}

@media (max-width: 820px) {
  .consent-row {
    margin-left: 0;
  }
}

@media (max-width: 640px) {
  .consent {
    grid-template-columns: 1fr;
  }
}
</style>

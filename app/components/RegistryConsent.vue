<template>
  <!-- Asking a registry reveals the name, so this question says what is
       revealed, and nothing is sent before the visitor agrees. -->
  <AlertDialog :open="domains !== null" @open-change="open => open || emit('answer', false)">
    <AlertDialogBackdrop class="page-backdrop" />
    <AlertDialogContent class="page-popup page-dialog consent">
      <AlertDialogTitle class="consent-title tt-display">
        {{ shown.single ? `ask the ${shown.ending} registry?` : 'ask the registries?' }}
      </AlertDialogTitle>
      <AlertDialogDescription class="consent-body">
        <template v-if="shown.single">
          Your browser sends <span class="mono">{{ shown.single }}</span> to the registry (RDAP), the company that runs
          {{ shown.ending }}. The registry can record the domain, your IP address, and the time.
        </template>
        <template v-else>
          Your browser sends each of these {{ shown.count }} domains{{ shown.mix }} to the registry of its ending
          (RDAP). A registry is the company that runs an ending, such as .com. Each registry can record the domain, your
          IP address, and the time.
        </template>
        If you agree, tiptil will not ask again on this device.
      </AlertDialogDescription>
      <div class="consent-actions">
        <!-- Only the visitor can agree: an agent's press on this button fails. -->
        <Button
          class="tt-btn tt-btn-ink tt-btn-sm"
          :data-agent-confirm="`Sends ${shown.single || `${shown.count} domains`}, the visitor's IP address and the time to ${shown.single ? 'the registry' : 'the registries'}`"
          @click="emit('answer', true)"
        >
          {{ shown.single ? 'ask the registry' : 'ask the registries' }}
        </Button>
        <AlertDialogClose class="tt-link">not now</AlertDialogClose>
      </div>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { getDomainTld } from '~/utils/resultPresentation'

const props = defineProps<{
  // The names to ask about, or null while there is no question.
  domains: string[] | null
  counts: { free: number; unsure: number }
}>()

const emit = defineEmits<{
  answer: [agreed: boolean]
}>()

const describe = () => {
  const domains = props.domains ?? []
  const [first = ''] = domains
  const { free, unsure } = props.counts
  return {
    single: domains.length === 1 ? first : '',
    ending: getDomainTld(first),
    count: domains.length,
    mix: free && unsure ? ` (${free} likely free, ${unsure} unsure)` : '',
  }
}

// Kept while the dialog closes, so its text does not change on the way out.
const shown = ref(describe())
watch(
  () => props.domains,
  domains => {
    if (domains) shown.value = describe()
  },
)
</script>

<style scoped>
.consent {
  width: min(520px, calc(100vw - 32px));
  padding: 22px 24px;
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
  margin-top: 18px;
  display: flex;
  gap: 14px;
  align-items: center;
}
</style>

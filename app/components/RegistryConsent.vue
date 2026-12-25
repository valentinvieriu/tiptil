<template>
  <!-- Asking a registry reveals the name, so this question says what is
       revealed, and nothing is sent before the visitor agrees. -->
  <AlertDialog :open="domains !== null" @open-change="open => open || emit('answer', 'no')">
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
      </AlertDialogDescription>
      <p class="consent-body">
        tiptil can also do this for you after each search, for up to {{ MAX_AUTO_REGISTRY_LOOKUPS }} domains that look
        free or unsure. You can switch it off in the settings. To find the right registry, your browser first loads the
        public list of registries from IANA, without a domain in the request.
      </p>
      <div class="consent-actions">
        <!-- Only the visitor can agree: an agent's press on these two fails. The smaller
             yes comes first, because the larger one lasts. -->
        <Button class="tt-btn tt-btn-ink" :data-agent-confirm="sends" @click="emit('answer', 'once')">
          only this time
        </Button>
        <Button
          class="tt-btn"
          :data-agent-confirm="`${sends}, and does the same for up to ${MAX_AUTO_REGISTRY_LOOKUPS} domains after each search`"
          @click="emit('answer', 'always')"
        >
          yes, after each search
        </Button>
        <AlertDialogClose class="tt-link">not now</AlertDialogClose>
      </div>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ConsentAnswer } from '~/composables/useRegistryLookups'
import { MAX_AUTO_REGISTRY_LOOKUPS } from '~/config/appConfig'
import { getDomainTld } from '~/utils/resultPresentation'

const props = defineProps<{
  // The names to ask about, or null while there is no question.
  domains: string[] | null
  counts: { free: number; unsure: number }
}>()

const emit = defineEmits<{
  answer: [answer: ConsentAnswer]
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

const sends = computed(() => {
  const { single, count } = shown.value
  return `Sends ${single || `${count} domains`}, the visitor's IP address and the time to ${single ? 'the registry' : 'the registries'}`
})
</script>

<style scoped>
.consent {
  width: min(520px, calc(100vw - 32px));
  padding: 22px 24px;
}

.consent-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.consent-body {
  max-width: 62ch;
  margin: 10px 0 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-base);
  line-height: var(--ds-leading-normal);
}

.consent-actions {
  margin-top: 20px;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline) var(--ds-gap-group);
  align-items: center;
}
</style>

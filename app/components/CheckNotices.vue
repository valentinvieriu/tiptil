<template>
  <PageNotice v-if="checkError" tone="danger" role="alert">
    <strong>The check stopped with an error.</strong> {{ checkError }}
    <template #action><Button class="tt-link" @click="rerun()">try again</Button></template>
  </PageNotice>

  <PageNotice v-else-if="wasCancelled && skipped > 0">
    <strong>You stopped the check.</strong> tiptil did not check {{ skipped }}
    {{ skipped === 1 ? 'domain' : 'domains' }}.
    <template #action><Button class="tt-link" @click="rerun()">check the rest</Button></template>
  </PageNotice>

  <PageNotice v-if="silentProviders.length" tone="warn">
    <strong>{{ joinNames(silentProviders) }} did not answer for many domains.</strong>
    For this reason, more domains can show as unsure.
  </PageNotice>

  <Collapsible v-if="errors.length" class="errors">
    <CollapsibleTrigger class="tt-link">
      {{ errors.length }} {{ errors.length === 1 ? 'error' : 'errors' }} during the check
    </CollapsibleTrigger>
    <CollapsiblePanel>
      <ul>
        <li v-for="(error, index) in errors" :key="index">{{ error }}</li>
      </ul>
    </CollapsiblePanel>
  </Collapsible>
</template>

<script setup lang="ts">
import type { SearchSession } from '~/composables/useSearchSession'
import { joinNames } from '~/utils/resultPresentation'

const props = defineProps<{ session: SearchSession }>()

const { checkError, wasCancelled, skipped, silentProviders, errors, rerun } = props.session
</script>

<style scoped>
.errors {
  margin-bottom: 18px;
  padding: 6px 14px;
  border: 1.5px dashed var(--tt-ink);
  border-radius: 8px;
  color: var(--tt-ink-2);
  background: var(--tt-paper-hi);
  font-size: 0.875rem;
}

.errors ul {
  margin: 4px 0 6px;
  padding-left: 18px;
}
</style>

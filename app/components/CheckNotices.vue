<template>
  <PageNotice v-if="checkError" tone="danger" role="alert">
    <strong>The check stopped with an error.</strong> {{ checkError }}
    <template #action><Button class="tt-link" @click="rerun()">try again</Button></template>
  </PageNotice>

  <!-- The visitor stopped the check, or chose more endings after it. -->
  <PageNotice v-else-if="skipped > 0">
    <strong v-if="wasCancelled">You stopped the check.</strong>
    {{ skipped }} {{ skipped === 1 ? 'ending is' : 'endings are' }} not checked yet.
    <template #action><Button class="tt-link" @click="rerun()">look up the rest</Button></template>
  </PageNotice>

  <PageNotice v-if="silentProviders.length" tone="warn">
    <strong>{{ joinNames(silentProviders) }} did not answer for many domains.</strong>
    For this reason, more domains can show as unsure.
  </PageNotice>
</template>

<script setup lang="ts">
import type { PageSession } from '~/composables/useSearchSession'
import { joinNames } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession }>()

const { checkError, wasCancelled, skipped, silentProviders, rerun } = props.session
</script>

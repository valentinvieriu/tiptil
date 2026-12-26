<template>
  <div v-if="!hasListNotice && (checkError || skipped > 0 || unanswered > 1)">
    <PageNotice v-if="checkError" tone="danger" role="alert">
      <strong>{{ checkError }}</strong>
      <template #action><Button class="tt-link" @click="rerun()">try again</Button></template>
    </PageNotice>

    <!-- The visitor stopped the check, or chose more endings after it. -->
    <PageNotice v-else-if="skipped > 0">
      <strong v-if="wasCancelled">You stopped the check.</strong>
      {{ skipped }} {{ skipped === 1 ? 'ending is' : 'endings are' }} not checked yet.
      <template #action><Button class="tt-link" @click="rerun()">look up the rest</Button></template>
    </PageNotice>

    <PageNotice v-else tone="warn">
      <strong>
        {{ silentProviders.length ? joinNames(silentProviders) : 'A DNS service' }} did not answer for
        {{ unanswered }} domains.
      </strong>
      They can still be free. Another try is as private as the first one.
      <template #action><Button class="tt-link" @click="rerun()">try these again</Button></template>
    </PageNotice>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { PageSession } from '~/composables/useSearchSession'
import { getMarkLook, getResultTone, getUnsureCause, joinNames } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession }>()

const { checkError, wasCancelled, skipped, silentProviders, isOpenChecking, openResults, rerun } = props.session

const hasListNotice = computed(
  () =>
    props.session.searched.value.length > 1 &&
    props.session.searched.value.includes(props.session.openName.value) &&
    (checkError.value || props.session.unchecked.value),
)

const unanswered = computed(() =>
  isOpenChecking.value
    ? 0
    : openResults.value.filter(
        result => getMarkLook(getResultTone(result)) === 'unsure' && getUnsureCause(result) === 'no-answer',
      ).length,
)
</script>

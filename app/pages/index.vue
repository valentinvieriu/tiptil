<template>
  <div class="page">
    <SiteMasthead />

    <main>
      <div :class="{ first: isStart }">
        <h1 v-if="isStart" class="title tt-display">Is your name still free?</h1>
        <h1 v-else class="visually-hidden">Is your name still free?</h1>

        <PageNotice v-if="linkIgnored.length" role="status">
          This link asked for {{ joinNames(linkIgnored) }}. tiptil does not check
          {{ linkIgnored.length === 1 ? 'it' : 'them' }}, so
          {{ linkIgnored.length === 1 ? 'it was' : 'they were' }} left out.
        </PageNotice>

        <SearchField :session="session">
          <p v-if="isStart && recent.length" class="recent">
            Recent:
            <Button
              v-for="label in recent"
              :key="label"
              class="recent-name mono"
              :aria-label="`search ${label} again`"
              @click="session.run(label)"
              >{{ label }}</Button
            >
            <Button class="tt-link" aria-label="clear recent names" @click="clearRecent">clear</Button>
          </p>
          <SegmentedControl v-if="saved.length" v-model="shown" class="tt-segments shown" aria-label="Show names">
            <SegmentedControlItem value="all">all names</SegmentedControlItem>
            <SegmentedControlItem value="saved">
              saved <span class="shown-count">{{ saved.length }}</span>
            </SegmentedControlItem>
          </SegmentedControl>
        </SearchField>

        <p class="visually-hidden" role="status">{{ announcement }}</p>
        <SavedList v-if="showsSaved" :items="saved" @remove="removeSaved" @clear="clearList" />
        <NameSheet v-else :session="session" />

        <Button v-if="isStart" class="invite" @click="jumpTo('why-trust')">
          <span class="tt-display">Why trust a circle?</span>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6L8 10.5 12.5 6" /></svg>
        </Button>
      </div>

      <WhyTrust v-if="isStart" />
    </main>

    <SiteFooter />
  </div>
  <SidePanel :session="session" />
  <RegistryConsent :domains="pending" :counts="pendingCounts" @answer="answerConsent" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from '@ui-sdk/vue/toast'
import { useSearchSession } from '~/composables/useSearchSession'
import { useWebMcp } from '~/composables/useWebMcp'
import { jumpTo } from '~/utils/jumpTo'
import { closePanel, panelView } from '~/utils/panel'
import { joinNames } from '~/utils/resultPresentation'

const session = useSearchSession()
const { announcement, linkIgnored } = session
const { blocks } = session.sheet
const { pending, pendingCounts, answerConsent } = session.lookups
const { saved, recent, removeSaved, clearSaved, restoreSaved, clearRecent } = session.shortlist

useWebMcp(session)

// Nobody searched yet.
const isStart = computed(() => blocks.value.length === 0)

const shown = ref('all')
const showsSaved = computed(() => shown.value === 'saved' && saved.value.length > 0)
// New names on the sheet want to be seen, and an empty list is not shown again by itself.
watch([() => blocks.value.length, session.requested], () => (shown.value = 'all'))
watch(
  () => saved.value.length,
  length => length === 0 && (shown.value = 'all'),
)

// Another name is in focus now, so the details of a domain are old news.
watch(
  () => session.requested.value?.label,
  () => panelView.value?.name === 'domain' && closePanel(),
)

const clearList = () => {
  const removed = clearSaved()
  toast(`Removed ${removed.length} saved domains`, {
    duration: 10_000,
    action: { label: 'Undo', onAction: () => restoreSaved(removed) },
  })
}
</script>

<style scoped>
.page {
  width: min(100% - 48px, 1392px);
  margin: 0 auto;
}

main {
  padding: 20px 0 64px;
}

/* The first view is complete by itself. The explanation starts below it. */
.first {
  display: flex;
  flex-direction: column;
  min-height: calc(100svh - 102px);
}

.title {
  margin: 24px 0 26px;
  font-size: var(--ds-text-hero);
  line-height: var(--ds-leading-display);
}

.recent {
  display: flex;
  flex-wrap: wrap;
  gap: 0 14px;
  align-items: center;
  margin: 0;
}

.recent-name {
  min-height: 32px;
  max-width: 100%;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-base);
  text-decoration: underline;
  text-decoration-color: var(--ds-rule);
  text-underline-offset: 4px;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.recent-name:hover {
  text-decoration-color: var(--ds-ink-1);
}

.shown {
  margin-left: auto;
}

.shown-count {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-action-text);
  background: var(--ds-pen);
  font-size: var(--ds-text-xs);
  font-variant-numeric: tabular-nums;
}

.invite {
  display: inline-flex;
  gap: var(--ds-gap-group);
  align-items: center;
  align-self: center;
  min-height: 60px;
  margin-top: auto;
  padding: 0 8px;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-2xl);
  cursor: pointer;
}

.invite:hover {
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 6px;
}

.invite svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (max-width: 640px) {
  .page {
    width: min(100% - 40px, 1392px);
  }

  .title {
    margin: 10px 0 18px;
  }
}
</style>

<template>
  <div class="saved-head">
    <Button class="tt-btn tt-btn-sm" :disabled="isBusy" @click="session.checkSaved()">
      {{ isBusy ? 'asking DNS…' : saved.length === 1 ? 'look it up again' : `look up all ${saved.length} again` }}
    </Button>
    <Button class="tt-link" @click="copyList">copy list</Button>
    <!-- Removes at once, and offers to undo it. -->
    <Button v-if="saved.length > 1" class="tt-link" @click="removeAll">remove all</Button>
  </div>

  <p v-if="saved.length === 0" class="saved-empty">Nothing is saved. Open a name and press “save”.</p>
  <ul v-else class="saved-list" role="list">
    <li v-for="item in saved" :key="item.domain" class="saved-item" :class="getMarkLook(item.tone)">
      <span class="saved-mark" aria-hidden="true"><CatalogMark :tone="item.tone" still class="saved-pen" /></span>
      <div class="saved-main">
        <Button class="saved-name mono" :aria-label="`show ${item.domain}`" @click="show(item.domain)">
          {{ splitDomain(item.domain).label }}<strong>{{ splitDomain(item.domain).tld }}</strong>
        </Button>
        <span class="saved-state">
          <strong>{{ TONE_LABELS[item.tone] }}</strong
          >{{ item.checkedAt ? `, checked ${describeAge(item.checkedAt)}` : '' }}
        </span>
        <Button v-if="isFreeTone(item.tone)" data-agent-hidden>
          <template #render="{ props: link }">
            <a
              v-bind="link"
              :href="getRegisterAction(item.domain).href"
              target="_blank"
              rel="noopener noreferrer"
              class="tt-link"
            >
              {{ getRegisterAction(item.domain).label }}
              <span class="visually-hidden">{{ item.domain }} (opens in a new tab)</span>
            </a>
          </template>
        </Button>
      </div>
      <Button class="saved-remove" :aria-label="`Remove ${item.domain}`" @click="removeSaved(item.domain)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
      </Button>
    </li>
  </ul>
  <p class="saved-note">
    This list stays on this device. An old answer can be wrong by now, so look again before you buy.
  </p>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { toast } from '@ui-sdk/vue/toast'
import type { PageSession } from '~/composables/useSearchSession'
import { describeAge } from '~/utils/age'
import { closePanel } from '~/utils/panel'
import { TONE_LABELS, getMarkLook, getRegisterAction, isFreeTone, splitDomain } from '~/utils/resultPresentation'

const props = defineProps<{ session: PageSession }>()

const { saved, removeSaved, clearSaved, restoreSaved } = props.session.shortlist

const isBusy = computed(() => saved.value.some(({ domain }) => props.session.checks.isWaiting(domain)))

const show = async (domain: string) => {
  closePanel()
  await props.session.showSaved(domain)
}

const removeAll = () => {
  const removed = clearSaved()
  toast(`Removed ${removed.length} saved domains`, {
    duration: 10_000,
    action: { label: 'Undo', onAction: () => restoreSaved(removed) },
  })
}

const copyList = async () => {
  try {
    await navigator.clipboard.writeText(saved.value.map(item => item.domain).join('\n'))
    toast(saved.value.length === 1 ? 'Copied 1 domain' : `Copied ${saved.value.length} domains`)
  } catch {
    toast.error('The browser did not allow the copy.')
  }
}
</script>

<style scoped>
.saved-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  align-items: center;
  padding-bottom: 14px;
  border-bottom: var(--ds-border-rule);
}

.saved-empty,
.saved-note {
  margin: 16px 0 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
}

.saved-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.saved-item {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  gap: var(--ds-gap-group);
  align-items: center;
  padding: 12px 0;
  border-bottom: var(--ds-border-rule);
}

.saved-mark {
  position: relative;
  height: 28px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  background: var(--ds-surface);
}

.saved-item.unsure .saved-mark {
  border-style: dashed;
}

.saved-item.crossed .saved-mark {
  border-color: var(--ds-ink-3);
}

.saved-pen {
  --pen-width: 3.4;
  top: -15.8%;
  left: -12%;
  width: 124%;
  height: 131.6%;
}

.saved-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.saved-name {
  max-width: 100%;
  padding: 0;
  border: 0;
  color: var(--ds-ink-2);
  background: none;
  font-size: var(--ds-text-lg);
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--ds-rule);
  text-underline-offset: 4px;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.saved-name:hover {
  text-decoration-color: var(--ds-ink-1);
}

.saved-name strong {
  color: var(--ds-ink-1);
}

.saved-state {
  color: var(--ds-ink-3);
  font-size: var(--ds-text-sm);
}

.saved-state strong {
  color: var(--ds-ink-2);
}

.saved-item.free .saved-state strong {
  color: var(--ds-pen);
}

.saved-remove {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-3);
  background: none;
  cursor: pointer;
}

.saved-remove:hover {
  color: var(--ds-ink-1);
}

.saved-remove svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

@media (pointer: coarse) {
  .saved-remove {
    width: 44px;
    height: 44px;
  }
}
</style>

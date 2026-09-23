<template>
  <section id="saved" class="saved" aria-labelledby="saved-title">
    <header class="saved-head">
      <h2 id="saved-title" class="tt-say">
        saved
        <span v-if="items.length" class="saved-count">{{ items.length }}</span>
      </h2>
      <button
        v-if="items.length"
        type="button"
        class="tt-quiet"
        @click="copyList"
      >
        {{ copied ? 'copied' : 'copy list' }}
      </button>
    </header>

    <p v-if="!items.length" class="saved-empty">
      Star names you like. They stay here while you try other ideas, on this device only.
    </p>

    <ul v-else class="saved-list" role="list">
      <li v-for="item in items" :key="item.domain" class="saved-item" :class="item.tone">
        <span class="saved-dot" aria-hidden="true"></span>
        <span class="saved-main">
          <span class="saved-name mono">
            <span class="saved-label">{{ splitDomain(item.domain).label }}</span><strong>{{ splitDomain(item.domain).tld }}</strong>
          </span>
          <span class="saved-tone tt-say">{{ TONE_LABELS[item.tone] }}</span>
        </span>
        <a
          v-if="item.tone === 'free' || item.tone === 'confirmed' || item.tone === 'premium'"
          :href="item.href"
          target="_blank"
          rel="noopener noreferrer"
          class="saved-link"
        >
          {{ item.tone === 'premium' ? 'price' : 'register' }}
          <span class="visually-hidden">{{ item.domain }} (opens in a new tab)</span>
        </a>
        <button
          type="button"
          class="saved-remove"
          :aria-label="`Remove ${item.domain}`"
          @click="emit('remove', item.domain)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </li>
    </ul>

    <button
      v-if="items.length > 1"
      type="button"
      class="saved-clear"
      :class="{ confirming: confirmingClear }"
      @click="handleClear"
    >
      {{ confirmingClear ? 'click again to remove all' : 'remove all' }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { SavedDomain } from '~/composables/useShortlist'
import { TONE_LABELS, splitDomain } from '~/utils/resultPresentation'

const props = defineProps<{
  items: SavedDomain[]
}>()

const emit = defineEmits<{
  remove: [domain: string]
  clear: []
}>()

const copied = ref(false)
const confirmingClear = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
let clearTimer: ReturnType<typeof setTimeout> | undefined

const copyList = async () => {
  try {
    await navigator.clipboard.writeText(props.items.map(item => item.domain).join('\n'))
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 1600)
  } catch {
    copied.value = false
  }
}

// Two-step clear instead of a dialog, so a stray click can't wipe the list.
const handleClear = () => {
  if (!confirmingClear.value) {
    confirmingClear.value = true
    clearTimeout(clearTimer)
    clearTimer = setTimeout(() => { confirmingClear.value = false }, 3000)
    return
  }

  confirmingClear.value = false
  emit('clear')
}
</script>

<style scoped>
.saved-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.saved-head h2 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  font-size: 1.45rem;
  line-height: 1.2;
}

.saved-count {
  color: var(--tt-lamp-text);
  font-family: var(--tt-text);
  font-size: 0.8rem;
  font-style: normal;
  font-variant-numeric: tabular-nums;
}

.saved-empty {
  margin: 10px 0 0;
  color: var(--tt-faint);
  font-size: 0.8125rem;
  line-height: 1.55;
}

.saved-list {
  display: grid;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.saved-item {
  --tone: var(--tt-faint);
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto auto;
  gap: 12px;
  align-items: center;
  padding: 11px 0;
  border-top: 1px solid var(--tt-line-soft);
}

.saved-item.free,
.saved-item.confirmed { --tone: var(--tt-lamp-text); }
.saved-item.unclear,
.saved-item.error { --tone: var(--tt-unsure); }
.saved-item.premium { --tone: var(--tt-premium); }
.saved-item.parked { --tone: var(--tt-parked); }

.saved-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tone);
}

.saved-item.free .saved-dot,
.saved-item.confirmed .saved-dot {
  background: var(--tt-lamp);
  box-shadow: 0 0 8px var(--tt-lamp-halo);
}

.saved-main {
  display: grid;
  min-width: 0;
}

.saved-name {
  overflow: hidden;
  font-size: 0.9rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.saved-label {
  color: var(--tt-mute);
}

.saved-name strong {
  color: var(--tone);
  font-weight: 400;
}

.saved-tone {
  color: var(--tt-faint);
  font-size: 0.9rem;
  line-height: 1.3;
}

.saved-link {
  color: var(--tt-mute);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-decoration-color: var(--tt-faint);
  text-underline-offset: 4px;
}

.saved-link:hover {
  color: var(--tt-ink);
}

.saved-remove {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  color: var(--tt-faint);
  background: none;
  cursor: pointer;
}

.saved-remove:hover {
  color: var(--tt-ink);
}

.saved-remove svg {
  width: 11px;
  height: 11px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.saved-clear {
  margin-top: 8px;
  padding: 2px 0;
  border: 0;
  color: var(--tt-faint);
  background: none;
  font: inherit;
  font-size: 0.78rem;
  cursor: pointer;
}

.saved-clear:hover {
  color: var(--tt-ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}

.saved-clear.confirming {
  color: var(--tt-danger);
}
</style>

<template>
  <section id="saved" class="saved tt-panel" aria-labelledby="saved-title">
    <header class="saved-head">
      <h2 id="saved-title" class="saved-title tt-caps">
        Saved
        <span v-if="items.length" class="saved-count">{{ items.length }}</span>
      </h2>
      <button v-if="items.length" type="button" class="tt-link" @click="copyList">
        {{ copied ? 'copied' : 'copy list' }}
      </button>
    </header>

    <p v-if="!items.length" class="saved-empty">
      Click the star next to a domain to save it here. The list stays on this device.
    </p>

    <ul v-else class="saved-list" role="list">
      <li v-for="item in items" :key="item.domain" class="saved-item" :class="item.tone">
        <span class="saved-dot" aria-hidden="true"></span>
        <span class="saved-main">
          <span class="saved-name mono">
            <span class="saved-label">{{ splitDomain(item.domain).label }}</span
            ><strong>{{ splitDomain(item.domain).tld }}</strong>
          </span>
          <span class="saved-tone">{{ TONE_LABELS[item.tone] }}</span>
        </span>
        <a
          v-if="item.href && (item.tone === 'free' || item.tone === 'confirmed')"
          :href="item.href"
          target="_blank"
          rel="noopener noreferrer"
          class="tt-link saved-link"
        >
          register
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
      class="tt-link saved-clear"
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
    copiedTimer = setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    copied.value = false
  }
}

// Two-step clear instead of a dialog, so a stray click can't wipe the list.
const handleClear = () => {
  if (!confirmingClear.value) {
    confirmingClear.value = true
    clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      confirmingClear.value = false
    }, 3000)
    return
  }

  confirmingClear.value = false
  emit('clear')
}
</script>

<style scoped>
.saved {
  padding: 14px 16px 16px;
}

.saved-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.saved-title {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
}

.saved-count {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 20px;
  padding: 0 5px;
  border-radius: 3px;
  color: var(--tt-paper);
  background: var(--tt-biro);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.saved-empty {
  margin: 8px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
  line-height: 1.5;
}

.saved-list {
  display: grid;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.saved-item {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto auto;
  gap: 10px;
  align-items: center;
  padding: 9px 0;
  border-top: 1px solid var(--tt-hair);
}

/* The row's mark in miniature: ring for free, strike for taken. */
.saved-dot {
  position: relative;
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--tt-ink-3);
  border-radius: 2px;
}

.saved-item.free .saved-dot,
.saved-item.confirmed .saved-dot {
  border-color: var(--tt-biro);
  border-radius: 50%;
}

.saved-item.confirmed .saved-dot {
  box-shadow:
    inset 0 0 0 2px var(--tt-paper),
    inset 0 0 0 3.5px var(--tt-biro);
}

.saved-item.unclear .saved-dot,
.saved-item.error .saved-dot {
  border-style: dashed;
  border-color: var(--tt-biro);
}

.saved-item:is(.expiring, .forsale, .parked, .taken) .saved-dot {
  background: linear-gradient(135deg, transparent 44%, var(--tt-graphite) 44% 58%, transparent 58%);
}

.saved-item.reserved .saved-dot {
  background:
    linear-gradient(135deg, transparent 44%, var(--tt-graphite) 44% 58%, transparent 58%),
    linear-gradient(45deg, transparent 44%, var(--tt-graphite) 44% 58%, transparent 58%);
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
  color: var(--tt-ink-2);
}

.saved-name strong {
  color: var(--tt-ink);
  font-weight: 600;
}

.saved-item.free .saved-name strong,
.saved-item.confirmed .saved-name strong {
  color: var(--tt-biro);
}

.saved-tone {
  color: var(--tt-ink-3);
  font-family: var(--tt-display);
  font-size: 0.72rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.3;
  text-transform: uppercase;
}

.saved-link {
  min-height: 28px;
  font-size: 0.74rem;
}

.saved-remove {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: var(--tt-ink-3);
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
  stroke-width: 1.8;
  stroke-linecap: round;
}

.saved-clear {
  margin-top: 6px;
  font-size: 0.74rem;
}

.saved-clear.confirming {
  color: var(--tt-red-ink);
  text-decoration-color: var(--tt-red-ink);
}
</style>

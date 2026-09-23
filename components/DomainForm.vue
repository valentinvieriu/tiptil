<template>
  <form class="search-form" novalidate @submit.prevent="handleSubmit">
    <div class="search-row">
      <div class="field" :class="{ invalid: Boolean(visibleError) }">
        <label for="domain" class="visually-hidden">Name to check, without an ending</label>
        <input
          id="domain"
          ref="inputEl"
          v-model="domain"
          type="text"
          name="domain"
          class="field-input mono"
          placeholder="yourname"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
          :aria-invalid="Boolean(visibleError)"
          aria-describedby="domain-note"
        />
        <span
          v-if="showSuffix"
          class="field-suffix"
          :style="{ '--chars': suffixOffset }"
          aria-hidden="true"
        >
          <span class="mono">{{ orderedSelection[0] }}</span>
          <span v-if="displayCount > 1" class="suffix-more">+{{ displayCount - 1 }}</span>
        </span>
        <kbd v-if="!domain" class="field-kbd" aria-hidden="true">/</kbd>
        <button
          v-else-if="!checking"
          type="button"
          class="field-clear"
          aria-label="Clear name"
          @click="clearDomain"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>

      <button
        v-if="!checking"
        type="submit"
        class="tt-btn tt-btn-moon go"
        :disabled="!parsed.label || displayCount === 0"
      >
        check {{ displayCount }} {{ displayCount === 1 ? 'domain' : 'domains' }}
      </button>
      <button v-else type="button" class="tt-btn tt-btn-outline go" @click="emit('cancel')">
        <span class="stop-icon" aria-hidden="true"></span>
        stop
      </button>
    </div>

    <p id="domain-note" class="field-note" :class="{ error: Boolean(visibleError) }" aria-live="polite">
      <template v-if="visibleError">
        {{ visibleError.message }}
        <template v-if="visibleError.suggestions.length">
          Try
          <template v-for="(suggestion, index) in visibleError.suggestions" :key="suggestion">
            <button type="button" class="inline-suggestion mono" @click="useSuggestion(suggestion)">{{ suggestion }}</button>{{ index < visibleError.suggestions.length - 1 ? ' or ' : '.' }}
          </template>
        </template>
      </template>
      <template v-else-if="normalizationNote">{{ normalizationNote }}</template>
      <template v-else-if="displayCount === 0">Pick at least one ending below.</template>
    </p>

    <div class="scope">
      <span id="scope-label" class="scope-label">endings</span>
      <div class="presets" role="group" aria-labelledby="scope-label">
        <button
          v-for="group in TLD_GROUPS"
          :key="group.key"
          type="button"
          class="preset"
          :class="groupState(group)"
          :aria-pressed="groupState(group) === 'all' ? 'true' : groupState(group) === 'some' ? 'mixed' : 'false'"
          :title="group.blurb"
          @click="toggleGroup(group)"
        >
          <span class="preset-dot" aria-hidden="true"></span>
          {{ group.label.toLowerCase() }}
          <span class="preset-count">
            {{ groupState(group) === 'some' ? `${groupSelectedCount(group)}/${group.tlds.length}` : group.tlds.length }}
          </span>
        </button>
        <button
          type="button"
          class="tt-quiet picker-toggle"
          :aria-expanded="pickerOpen"
          aria-controls="tld-picker"
          @click="pickerOpen = !pickerOpen"
        >
          {{ pickerOpen ? 'done' : 'choose endings' }}
          <svg viewBox="0 0 16 16" aria-hidden="true" :class="{ flipped: pickerOpen }"><path d="M4 6l4 4 4-4" /></svg>
        </button>
      </div>
    </div>

    <div v-if="pickerOpen" id="tld-picker" class="picker">
      <div class="picker-top">
        <label class="visually-hidden" for="tld-filter">Filter endings</label>
        <input
          id="tld-filter"
          v-model="tldQuery"
          type="search"
          class="picker-filter mono"
          placeholder="Filter, e.g. de"
          autocomplete="off"
          spellcheck="false"
        />
        <span class="picker-summary">{{ selectedCount }} selected</span>
        <button type="button" class="tt-quiet" :disabled="selectedCount === 0" @click="selected = []">
          clear all
        </button>
      </div>

      <div class="picker-groups">
        <section v-for="group in pickerGroups" :key="group.key" class="picker-group" :aria-label="group.label">
          <header class="picker-group-head">
            <strong class="tt-say">{{ group.label.toLowerCase() }}</strong>
            <span>{{ group.blurb }}</span>
            <span class="picker-group-actions">
              <button type="button" class="tt-quiet" @click="setGroup(group, true)">all</button>
              <button type="button" class="tt-quiet" @click="setGroup(group, false)">none</button>
            </span>
          </header>
          <div class="chips">
            <button
              v-for="tld in group.visible"
              :key="tld"
              type="button"
              class="tld-chip mono"
              :aria-pressed="selectedSet.has(tld)"
              @click="toggleTld(tld)"
            >
              {{ tld }}
            </button>
          </div>
        </section>
        <p v-if="pickerGroups.length === 0" class="picker-empty">No endings match “{{ tldQuery }}”.</p>
      </div>
    </div>

    <p v-if="displayCount > LARGE_SCAN" class="scope-note">
      {{ displayCount }} endings take a while to check. Results appear as they come in, and you can stop at any time.
    </p>

    <div v-if="recent.length" class="recent">
      <span class="recent-label">recent</span>
      <button
        v-for="label in recent"
        :key="label"
        type="button"
        class="recent-chip mono"
        :disabled="checking"
        @click="runLabel(label)"
      >
        {{ label }}
      </button>
      <button type="button" class="tt-quiet recent-clear" @click="emit('clearRecent')">clear</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ALL_TLDS, TLD_GROUPS, compareTlds, type TldGroup } from '~/utils/resultPresentation'

const props = defineProps<{
  checking: boolean
  recent: string[]
}>()

const emit = defineEmits<{
  submit: [payload: { domain: string, tlds: string[] }]
  cancel: []
  clearRecent: []
}>()

const ENDINGS_KEY = 'tiptil:endings'
const LARGE_SCAN = 60
// Past this length the inline ending preview would run into the clear button.
const SUFFIX_MAX_CHARS = 16
const PLACEHOLDER = 'yourname'

const inputEl = ref<HTMLInputElement | null>(null)
const domain = ref('')
const attempted = ref(false)
const selected = ref<string[]>([...TLD_GROUPS[0].tlds])
const pickerOpen = ref(false)
const tldQuery = ref('')

const selectedSet = computed(() => new Set(selected.value))
const selectedCount = computed(() => selected.value.length)
const orderedSelection = computed(() => [...selected.value].sort(compareTlds))

/**
 * Accept what people paste: "https://www.Lumen.ai/pricing" becomes the label
 * "lumen" plus the ending ".ai", which gets added to the selection.
 */
const parseInput = (raw: string) => {
  let value = raw.trim().toLowerCase()
  const original = value
  value = value
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '')
    .replace(/\.+$/, '')

  const dot = value.indexOf('.')
  const label = dot === -1 ? value : value.slice(0, dot)
  const suffix = dot === -1 ? '' : value.slice(dot)

  return { label, suffix, rewritten: label !== original }
}

const parsed = computed(() => parseInput(domain.value))

const knownSuffix = computed(() =>
  parsed.value.suffix && ALL_TLDS.includes(parsed.value.suffix) ? parsed.value.suffix : ''
)

const addsSuffix = computed(() => Boolean(knownSuffix.value) && !selectedSet.value.has(knownSuffix.value))
const displayCount = computed(() => selectedCount.value + (addsSuffix.value ? 1 : 0))

interface Validation {
  message: string
  suggestions: string[]
  // Soft problems (too short) only show after a submit attempt, so typing
  // the first letter doesn't flash an error.
  soft?: boolean
}

const validation = computed<Validation | null>(() => {
  const label = parsed.value.label
  if (!label) return null

  if (/\s/.test(label)) {
    const joined = label.replace(/\s+/g, '')
    const hyphenated = label.replace(/\s+/g, '-')
    return {
      message: "Domain names can't contain spaces.",
      suggestions: [joined, hyphenated].filter(candidate => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(candidate)),
    }
  }

  if (/[^\x00-\x7f]/.test(label)) {
    return { message: "Accented and non-Latin letters aren't supported yet.", suggestions: [] }
  }

  if (/[^a-z0-9-]/.test(label)) {
    return { message: 'Use only letters, numbers and hyphens.', suggestions: [] }
  }

  if (label.startsWith('-') || label.endsWith('-')) {
    const trimmed = label.replace(/^-+|-+$/g, '')
    return { message: "A name can't start or end with a hyphen.", suggestions: trimmed.length >= 2 ? [trimmed] : [] }
  }

  if (label.length > 63) {
    return { message: 'Keep it to 63 characters or fewer.', suggestions: [] }
  }

  if (label.length < 2) {
    return { message: 'Use at least 2 characters.', suggestions: [], soft: true }
  }

  return null
})

const visibleError = computed(() => {
  const result = validation.value
  if (!result) return null
  return result.soft && !attempted.value ? null : result
})

const normalizationNote = computed(() => {
  if (validation.value || !parsed.value.label || !parsed.value.rewritten) return ''
  const label = `“${parsed.value.label}”`

  if (knownSuffix.value) {
    return addsSuffix.value
      ? `We'll check ${label} and add ${knownSuffix.value} to your endings.`
      : `We'll check ${label}. ${knownSuffix.value} is already in your endings.`
  }

  return parsed.value.suffix
    ? `We'll check just ${label}. Choose endings below.`
    : `We'll check ${label}.`
})

const suffixOffset = computed(() => (domain.value ? domain.value.length : PLACEHOLDER.length))

const showSuffix = computed(() =>
  selectedCount.value > 0 &&
  !parsed.value.suffix &&
  !parsed.value.rewritten &&
  !validation.value &&
  suffixOffset.value <= SUFFIX_MAX_CHARS
)

const groupSelectedCount = (group: TldGroup) => group.tlds.filter(tld => selectedSet.value.has(tld)).length

const groupState = (group: TldGroup): 'all' | 'some' | 'none' => {
  const count = groupSelectedCount(group)
  if (count === 0) return 'none'
  return count === group.tlds.length ? 'all' : 'some'
}

const setGroup = (group: TldGroup, on: boolean) => {
  if (on) {
    selected.value = Array.from(new Set([...selected.value, ...group.tlds]))
  } else {
    const groupTlds = new Set(group.tlds)
    selected.value = selected.value.filter(tld => !groupTlds.has(tld))
  }
}

const toggleGroup = (group: TldGroup) => setGroup(group, groupState(group) !== 'all')

const toggleTld = (tld: string) => {
  selected.value = selectedSet.value.has(tld)
    ? selected.value.filter(item => item !== tld)
    : [...selected.value, tld]
}

const pickerGroups = computed(() => {
  const query = tldQuery.value.trim().toLowerCase().replace(/^\.+/, '')

  return TLD_GROUPS
    .map(group => ({
      ...group,
      visible: query ? group.tlds.filter(tld => tld.slice(1).includes(query)) : group.tlds,
    }))
    .filter(group => group.visible.length > 0)
})

const handleSubmit = () => {
  if (props.checking) return
  attempted.value = true

  const { label } = parsed.value
  if (!label || validation.value) {
    inputEl.value?.focus()
    return
  }

  if (addsSuffix.value) {
    selected.value = [...selected.value, knownSuffix.value]
  }

  if (selectedCount.value === 0) return

  domain.value = label
  attempted.value = false
  emit('submit', { domain: label, tlds: orderedSelection.value })
}

const runLabel = (label: string) => {
  domain.value = label
  handleSubmit()
}

const useSuggestion = (suggestion: string) => {
  domain.value = suggestion
  inputEl.value?.focus()
}

const clearDomain = () => {
  domain.value = ''
  attempted.value = false
  inputEl.value?.focus()
}

// "/" focuses the search from anywhere, like most search-first tools.
const handleGlobalKeydown = (event: KeyboardEvent) => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
  event.preventDefault()
  inputEl.value?.focus()
  inputEl.value?.select()
}

onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(ENDINGS_KEY) ?? 'null')
    if (Array.isArray(stored)) {
      const known = stored.filter((tld): tld is string => typeof tld === 'string' && ALL_TLDS.includes(tld))
      if (known.length > 0) selected.value = known
    }
  } catch {
    // Keep the default selection.
  }

  watch(selected, value => {
    try {
      localStorage.setItem(ENDINGS_KEY, JSON.stringify(value))
    } catch {
      // Selection just won't persist.
    }
  })

  window.addEventListener('keydown', handleGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})

defineExpose({ runLabel })
</script>

<style scoped>
.search-form {
  display: grid;
}

.search-row {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.field {
  position: relative;
  flex: 1;
  min-width: 0;
  --field-pad: 20px;
  --field-size: 1.375rem;
}

.field-input {
  width: 100%;
  height: 62px;
  padding: 0 54px 0 var(--field-pad);
  border: 0;
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-wall);
  font-size: var(--field-size);
  font-weight: 400;
  box-shadow: inset 0 0 0 1px var(--tt-line);
  transition: box-shadow 160ms ease;
}

.field-input::placeholder {
  color: var(--tt-faint);
  font-weight: 300;
}

.field-input:focus {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

.field.invalid .field-input {
  box-shadow: inset 0 0 0 1px var(--tt-danger);
}

/* Monospace input, so the preview can sit right after the typed text. */
.field-suffix {
  position: absolute;
  top: 50%;
  left: calc(var(--field-pad) + var(--chars) * 1ch);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--tt-faint);
  font-family: var(--tt-mono);
  font-size: var(--field-size);
  font-weight: 300;
  transform: translateY(-50%);
  pointer-events: none;
}

.suffix-more {
  color: var(--tt-faint);
  font-family: var(--tt-text);
  font-size: 0.75rem;
}

.field-kbd,
.field-clear {
  position: absolute;
  top: 50%;
  right: 16px;
  transform: translateY(-50%);
}

.field-kbd {
  color: var(--tt-faint);
  font-family: var(--tt-mono);
  font-size: 0.8rem;
  pointer-events: none;
}

.field-clear {
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  color: var(--tt-faint);
  background: none;
  cursor: pointer;
}

.field-clear:hover {
  color: var(--tt-ink);
}

.field-clear svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.go {
  min-width: 176px;
  height: 62px;
  padding: 0 24px;
  border-radius: var(--tt-radius);
  font-size: 0.95rem;
}

.stop-icon {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  background: currentColor;
}

.field-note {
  min-height: 1.5em;
  margin: 8px 2px 0;
  color: var(--tt-mute);
  font-size: 0.84rem;
}

.field-note.error {
  color: var(--tt-danger);
}

.inline-suggestion {
  padding: 0 3px;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-size: inherit;
  text-decoration: underline;
  text-decoration-color: var(--tt-faint);
  text-underline-offset: 3px;
  cursor: pointer;
}

.scope,
.recent {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.scope {
  margin-top: 6px;
}

.recent {
  margin-top: 14px;
}

.scope-label,
.recent-label {
  width: 76px;
  color: var(--tt-faint);
  font-size: 0.8125rem;
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.preset {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 14px 0 11px;
  border: 0;
  border-radius: 999px;
  color: var(--tt-mute);
  background: none;
  font: inherit;
  font-size: 0.875rem;
  box-shadow: inset 0 0 0 1px var(--tt-line);
  cursor: pointer;
  transition: color 160ms ease, box-shadow 160ms ease;
}

.preset:hover {
  color: var(--tt-ink);
}

.preset-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px var(--tt-faint);
}

.preset.all {
  color: var(--tt-ink);
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

.preset.all .preset-dot {
  background: var(--tt-ink);
  box-shadow: none;
}

/* Half-lit: some endings in this group are picked. */
.preset.some {
  color: var(--tt-ink);
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.preset.some .preset-dot {
  background: linear-gradient(90deg, var(--tt-ink) 50%, transparent 50%);
  box-shadow: inset 0 0 0 1px var(--tt-ink);
}

.preset-count {
  color: var(--tt-faint);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.picker-toggle {
  margin-left: 4px;
}

.picker-toggle svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 160ms ease;
}

.picker-toggle svg.flipped {
  transform: rotate(180deg);
}

.picker {
  margin-top: 14px;
  border-radius: var(--tt-radius);
  background: var(--tt-wall);
  box-shadow: inset 0 0 0 1px var(--tt-line);
}

.picker-top {
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 12px 14px;
  border-bottom: 1px solid var(--tt-line-soft);
}

.picker-filter {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--tt-radius-sm);
  color: var(--tt-ink);
  background: var(--tt-recess);
  font-size: 0.875rem;
}

.picker-filter::placeholder {
  color: var(--tt-faint);
}

.picker-filter:focus {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

.picker-summary {
  color: var(--tt-faint);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.picker-groups {
  max-height: 340px;
  overflow-y: auto;
  padding: 4px 14px 14px;
  overscroll-behavior: contain;
}

.picker-group + .picker-group {
  border-top: 1px solid var(--tt-line-soft);
}

.picker-group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  padding: 14px 0 10px;
}

.picker-group-head strong {
  color: var(--tt-ink);
  font-size: 1.1rem;
}

.picker-group-head > span:not(.picker-group-actions) {
  color: var(--tt-faint);
  font-size: 0.8125rem;
}

.picker-group-actions {
  display: inline-flex;
  gap: 12px;
  margin-left: auto;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tld-chip {
  min-width: 54px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  color: var(--tt-faint);
  background: var(--tt-recess);
  font-size: 0.8125rem;
  cursor: pointer;
  transition: color 160ms ease, background-color 160ms ease;
}

.tld-chip:hover {
  color: var(--tt-mute);
}

.tld-chip[aria-pressed="true"] {
  color: var(--tt-ink);
  background: var(--tt-raised);
  box-shadow: inset 0 0 0 1px var(--tt-mute);
}

.picker-empty {
  margin: 12px 0 0;
  color: var(--tt-faint);
  font-size: 0.875rem;
}

.scope-note {
  margin: 12px 0 0;
  color: var(--tt-mute);
  font-size: 0.8125rem;
}

.recent-chip {
  height: 28px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  color: var(--tt-mute);
  background: var(--tt-wall);
  font-size: 0.8125rem;
  cursor: pointer;
  transition: color 160ms ease;
}

.recent-chip:hover:not(:disabled) {
  color: var(--tt-ink);
}

.recent-chip:disabled {
  cursor: default;
  opacity: 0.6;
}

.recent-clear {
  margin-left: 6px;
  font-size: 0.8rem;
}

@media (max-width: 640px) {
  .search-row {
    flex-direction: column;
  }

  .field {
    --field-pad: 16px;
    --field-size: 1.2rem;
  }

  .field-input {
    height: 56px;
  }

  .go {
    width: 100%;
    height: 50px;
  }

  .scope-label,
  .recent-label {
    width: 100%;
  }
}
</style>

<template>
  <form class="search-form" novalidate @submit.prevent="handleSubmit">
    <div class="field" :class="{ invalid: Boolean(visibleError) }">
      <label for="domain" class="visually-hidden">Name to check, without an ending</label>
      <svg class="field-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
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
      <template v-else-if="displayCount === 0">Choose at least one ending below.</template>
    </p>

    <div class="actions-row">
      <button
        v-if="!checking"
        type="submit"
        class="tt-btn tt-btn-ink go"
        :disabled="!parsed.label || displayCount === 0"
      >
        check {{ displayCount }} {{ displayCount === 1 ? 'domain' : 'domains' }}
      </button>
      <button v-else type="button" class="tt-btn go" @click="emit('cancel')">
        <span class="stop-icon" aria-hidden="true"></span>
        stop
      </button>
      <button
        type="button"
        class="tt-btn picker-toggle"
        :aria-expanded="pickerOpen"
        aria-controls="tld-picker"
        @click="pickerOpen = !pickerOpen"
      >
        {{ pickerOpen ? 'done' : 'choose endings' }}
        <svg viewBox="0 0 16 16" aria-hidden="true" :class="{ flipped: pickerOpen }"><path d="M4 6l4 4 4-4" /></svg>
      </button>
    </div>

    <div class="scope">
      <span id="scope-label" class="scope-label tt-caps">Groups of endings</span>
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
          <span class="preset-letter" aria-hidden="true">{{ GROUP_LETTERS[group.key] }}</span>
          {{ group.label }}
          <span class="preset-count">
            {{ groupState(group) === 'some' ? `${groupSelectedCount(group)}/${group.tlds.length}` : group.tlds.length }}
          </span>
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
          placeholder="Filter, for example .de"
          autocomplete="off"
          spellcheck="false"
        />
        <span class="picker-summary">{{ selectedCount }} selected</span>
        <button type="button" class="tt-link" :disabled="selectedCount === 0" @click="selected = []">
          clear all
        </button>
      </div>

      <div class="picker-groups">
        <section v-for="group in pickerGroups" :key="group.key" class="picker-group" :aria-label="group.label">
          <header class="picker-group-head">
            <span class="preset-letter" aria-hidden="true">{{ GROUP_LETTERS[group.key] }}</span>
            <strong class="tt-caps">{{ group.label }}</strong>
            <span class="picker-group-actions">
              <button type="button" class="tt-link" @click="setGroup(group, true)">all</button>
              <button type="button" class="tt-link" @click="setGroup(group, false)">none</button>
            </span>
            <span class="picker-group-blurb">{{ group.blurb }}</span>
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
      A check of {{ displayCount }} endings takes some time. Results show as they arrive. You can stop the check at any time.
    </p>

    <div v-if="recent.length" class="recent">
      <span class="recent-label tt-caps">Recent</span>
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
      <button type="button" class="tt-link recent-clear" @click="emit('clearRecent')">clear</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ALL_TLDS, GROUP_LETTERS, TLD_GROUPS, compareTlds, type TldGroup } from '~/utils/resultPresentation'
import { popularTLDs } from '~/utils/tlds'
import { parseDomainInput } from '~/utils/domainInput'

const props = defineProps<{
  checking: boolean
  recent: string[]
}>()

const emit = defineEmits<{
  submit: [payload: { domain: string, tlds: string[] }]
  cancel: []
  clearRecent: []
  // The label and endings as typed, so the page can print the catalog before a check.
  draft: [payload: { label: string, tlds: string[] }]
}>()

const ENDINGS_KEY = 'tiptil:endings'
const LARGE_SCAN = 60
// Past this length the inline ending preview would run into the clear button.
const SUFFIX_MAX_CHARS = 16
const PLACEHOLDER = 'yourname'

const inputEl = ref<HTMLInputElement | null>(null)
const domain = ref('')
const attempted = ref(false)
const selected = ref<string[]>([...popularTLDs])
const pickerOpen = ref(false)
const tldQuery = ref('')

const selectedSet = computed(() => new Set(selected.value))
const selectedCount = computed(() => selected.value.length)
const orderedSelection = computed(() => [...selected.value].sort(compareTlds))

const parsed = computed(() => parseDomainInput(domain.value))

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
      message: 'A name cannot contain spaces.',
      suggestions: [joined, hyphenated].filter(candidate => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(candidate)),
    }
  }

  if (/[^\x00-\x7f]/.test(label)) {
    return { message: 'tiptil cannot check accented or non-Latin letters yet.', suggestions: [] }
  }

  if (/[^a-z0-9-]/.test(label)) {
    return { message: 'Use only the letters a to z, numbers, and hyphens.', suggestions: [] }
  }

  if (label.startsWith('-') || label.endsWith('-')) {
    const trimmed = label.replace(/^-+|-+$/g, '')
    return { message: 'A name cannot start or end with a hyphen.', suggestions: trimmed.length >= 2 ? [trimmed] : [] }
  }

  if (label.length > 63) {
    return { message: 'Use 63 characters or fewer.', suggestions: [] }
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
      ? `tiptil will check ${label} and add ${knownSuffix.value} to your endings.`
      : `tiptil will check ${label}. Your endings already include ${knownSuffix.value}.`
  }

  return parsed.value.suffix
    ? `tiptil does not know that ending. It will check ${label} with the endings that you choose below.`
    : `tiptil will check ${label}.`
})

const suffixOffset = computed(() => (domain.value ? domain.value.length : PLACEHOLDER.length))

watch(
  [() => (validation.value ? '' : parsed.value.label), orderedSelection],
  ([label, tlds]) => emit('draft', { label, tlds }),
  { immediate: true },
)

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

// Returns whether a check was started.
const handleSubmit = (): boolean => {
  if (props.checking) return false
  attempted.value = true

  const { label } = parsed.value
  if (!label || validation.value) {
    inputEl.value?.focus()
    return false
  }

  if (addsSuffix.value) {
    selected.value = [...selected.value, knownSuffix.value]
  }

  if (selectedCount.value === 0) return false

  domain.value = label
  attempted.value = false
  emit('submit', { domain: label, tlds: orderedSelection.value })
  return true
}

// Set when a link, not the visitor, changed the selection, so opening a
// shared link does not overwrite the endings this device remembers.
let skipPersist = false

/**
 * Fills the form from a link and optionally submits it. The name goes through
 * the same parsing and validation as typed input, so a bad name shows the
 * usual error instead of starting a check. Returns whether a check started.
 */
const load = (request: { name?: string, tlds?: string[], submit: boolean }): boolean => {
  if (request.tlds) {
    const next = [...request.tlds]
    const unchanged = next.length === selected.value.length && next.every(tld => selectedSet.value.has(tld))
    if (!unchanged) {
      skipPersist = true
      selected.value = next
    }
  }

  if (request.name !== undefined) {
    domain.value = request.name
    attempted.value = false
  }

  return request.submit && Boolean(request.name) ? handleSubmit() : false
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
    if (skipPersist) {
      skipPersist = false
      return
    }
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

// Why the current name cannot be checked, for agents (see utils/webmcp.ts).
const errorMessage = computed(() => validation.value?.message ?? '')

defineExpose({ runLabel, load, errorMessage })
</script>

<style scoped>
.search-form {
  display: grid;
}

.field {
  position: relative;
  --field-pad: 46px;
  --field-size: 1.3rem;
}

.field-icon {
  position: absolute;
  top: 50%;
  left: 16px;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--tt-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  transform: translateY(-50%);
  pointer-events: none;
}

.field-input {
  width: 100%;
  height: 58px;
  padding: 0 52px 0 var(--field-pad);
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper-hi);
  font-size: var(--field-size);
  font-weight: 450;
}

.field-input:focus {
  outline: none;
  box-shadow: inset 0 0 0 1.5px var(--tt-paper-hi), inset 0 0 0 3px var(--tt-ink);
}

.field-input:focus-visible {
  outline: 2px solid var(--tt-biro);
  outline-offset: 3px;
}

.field.invalid .field-input {
  border-color: var(--tt-red-ink);
}

/* Monospace input, so the preview can sit right after the typed text. */
.field-suffix {
  position: absolute;
  top: 50%;
  left: calc(var(--field-pad) + 2px + var(--chars) * 1ch);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--tt-ink-3);
  font-family: var(--tt-mono);
  font-size: var(--field-size);
  font-weight: 400;
  transform: translateY(-50%);
  pointer-events: none;
}

.suffix-more {
  font-family: var(--tt-display);
  font-size: 0.8rem;
  font-stretch: 75%;
  font-weight: 700;
}

.field-kbd,
.field-clear {
  position: absolute;
  top: 50%;
  right: 14px;
  transform: translateY(-50%);
}

.field-kbd {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1.5px solid var(--tt-ink-3);
  border-radius: 4px;
  color: var(--tt-ink-2);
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
  border-radius: 4px;
  color: var(--tt-ink-2);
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
  stroke-width: 1.8;
  stroke-linecap: round;
}

.field-note {
  min-height: 1.5em;
  margin: 8px 1px 0;
  color: var(--tt-ink-2);
  font-size: 0.84rem;
}

.field-note.error {
  color: var(--tt-red-ink);
}

.inline-suggestion {
  padding: 0 3px;
  border: 0;
  color: var(--tt-ink);
  background: none;
  font-size: inherit;
  text-decoration: underline;
  text-decoration-color: var(--tt-biro);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 3px;
  cursor: pointer;
}

.actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.go {
  flex: 1 1 180px;
  min-height: 52px;
  font-size: 1.05rem;
}

.picker-toggle {
  flex: 0 1 auto;
  min-height: 52px;
}

.picker-toggle svg {
  transition: transform 160ms ease;
}

.picker-toggle svg.flipped {
  transform: rotate(180deg);
}

.stop-icon {
  width: 10px;
  height: 10px;
  border-radius: 1px;
  background: currentColor;
}

.scope,
.recent {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.scope {
  margin-top: 22px;
}

.recent {
  margin-top: 22px;
}

.scope-label,
.recent-label {
  width: 100%;
  font-size: 0.8rem;
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* Group keys: a red letter block, then the group's name and size. */
.preset {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  height: 36px;
  padding: 0 11px 0 6px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: transparent;
  font-family: var(--tt-display);
  font-size: 0.86rem;
  font-stretch: 75%;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

.preset-letter {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.5px solid var(--tt-red);
  border-radius: 3px;
  color: var(--tt-red-ink);
  font-family: var(--tt-display);
  font-size: 0.85rem;
  font-stretch: 70%;
  font-weight: 850;
}

.preset-count {
  color: var(--tt-ink-3);
  font-variant-numeric: tabular-nums;
}

.preset:hover {
  box-shadow: inset 0 0 0 1.5px var(--tt-paper), inset 0 0 0 2.5px var(--tt-ink);
}

.preset.all {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.preset.all .preset-letter,
.preset.some .preset-letter {
  border-color: var(--tt-red);
  color: var(--tt-on-red);
  background: var(--tt-red);
}

.preset.all .preset-count {
  color: var(--tt-paper);
  opacity: 0.7;
}

.preset.all:hover {
  box-shadow: inset 0 0 0 1.5px var(--tt-paper);
}

/* Half picked: a second line inside, like a pressed box. */
.preset.some {
  box-shadow: inset 0 0 0 1.5px var(--tt-paper), inset 0 0 0 2.5px var(--tt-ink);
}

.picker {
  margin-top: 14px;
  border: 2px solid var(--tt-ink);
  border-radius: var(--tt-radius-panel);
  background: var(--tt-paper-hi);
}

.picker-top {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  align-items: center;
  padding: 12px 14px;
  border-bottom: 1.5px solid var(--tt-ink);
}

.picker-filter {
  flex: 1 1 160px;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border: 1.5px solid var(--tt-ink);
  border-radius: var(--tt-radius);
  color: var(--tt-ink);
  background: var(--tt-paper);
  font-size: 0.875rem;
}

.picker-filter:focus {
  outline: 2px solid var(--tt-biro);
  outline-offset: 2px;
}

.picker-summary {
  color: var(--tt-ink-2);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.picker-groups {
  max-height: 360px;
  overflow-y: auto;
  padding: 2px 14px 14px;
  overscroll-behavior: contain;
}

.picker-group + .picker-group {
  border-top: 1px solid var(--tt-hair);
}

.picker-group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  align-items: center;
  padding: 14px 0 10px;
}

.picker-group-head strong {
  font-size: 0.95rem;
}

.picker-group-blurb {
  width: 100%;
  color: var(--tt-ink-2);
  font-size: 0.8rem;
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
  min-width: 52px;
  height: 30px;
  padding: 0 9px;
  border: 1.2px solid var(--tt-ink-3);
  border-radius: 4px;
  color: var(--tt-ink-2);
  background: transparent;
  font-size: 0.8rem;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease;
}

.tld-chip:hover {
  border-color: var(--tt-ink);
  color: var(--tt-ink);
}

.tld-chip[aria-pressed="true"] {
  border-color: var(--tt-ink);
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.picker-empty {
  margin: 12px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.875rem;
}

.scope-note {
  margin: 12px 0 0;
  color: var(--tt-ink-2);
  font-size: 0.82rem;
}

.recent-chip {
  height: 30px;
  padding: 0 10px;
  border: 1.2px solid var(--tt-ink);
  border-radius: 4px;
  color: var(--tt-ink);
  background: transparent;
  font-size: 0.82rem;
  cursor: pointer;
  transition: box-shadow 140ms ease;
}

.recent-chip:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1.2px var(--tt-paper), inset 0 0 0 2.2px var(--tt-ink);
}

.recent-chip:disabled {
  cursor: default;
  opacity: 0.5;
}

.recent-clear {
  margin-left: 4px;
}

@media (max-width: 640px) {
  .field {
    --field-pad: 42px;
    --field-size: 1.15rem;
  }

  .field-input {
    height: 54px;
  }

  .go,
  .picker-toggle {
    width: 100%;
    flex-basis: 100%;
  }
}
</style>

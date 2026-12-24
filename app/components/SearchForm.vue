<template>
  <!-- The button runs the check, also for Enter, so it knows when the check ends. -->
  <form class="search-form" novalidate @submit.prevent>
    <Field class="search-field" :invalid="visibleProblem ? true : undefined">
      <FieldLabel class="visually-hidden">Name, without an ending</FieldLabel>
      <InputGroup class="field">
        <svg class="field-icon" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
        <Input
          ref="input"
          v-model="name"
          type="text"
          name="domain"
          class="field-input mono"
          placeholder="yourname"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
        />
        <span v-if="showsSuffix" class="field-suffix" :style="{ '--chars': typedLength }" aria-hidden="true">
          <span class="mono">{{ orderedEndings[0] }}</span>
          <span v-if="count > 1" class="suffix-more">+{{ count - 1 }}</span>
        </span>
        <kbd v-if="!name" class="field-kbd" aria-hidden="true">/</kbd>
        <InputClear v-if="!checking" class="field-clear" aria-label="Clear name">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </InputClear>
      </InputGroup>

      <FieldError v-if="visibleProblem" match class="field-note error">
        {{ visibleProblem.message }}
        <template v-if="visibleProblem.suggestions.length">
          Try
          <template v-for="(suggestion, index) in visibleProblem.suggestions" :key="suggestion">
            <Button class="inline-suggestion mono" @click="useSuggestion(suggestion)">{{ suggestion }}</Button
            >{{ index < visibleProblem.suggestions.length - 1 ? ' or ' : '.' }}
          </template>
        </template>
      </FieldError>
      <FieldDescription v-else class="field-note">
        {{ note || (count === 0 ? 'Choose at least one ending below.' : '') }}
      </FieldDescription>
    </Field>

    <div class="actions-row">
      <Button
        type="submit"
        class="tt-btn tt-btn-ink go"
        :class="{ busy: checking }"
        :disabled="!canSubmit"
        pending-announcement="Checking"
        @click="handleCheck"
      >
        <template v-if="checking">checking {{ done }} of {{ total }}</template>
        <template v-else>check {{ count }} {{ count === 1 ? 'domain' : 'domains' }}</template>
      </Button>
      <Button v-if="checking" class="tt-btn stop" @click="stop()">
        <span class="stop-icon" aria-hidden="true"></span>
        stop
      </Button>
      <div v-show="!checking" class="endings">
        <EndingsPicker v-model="endings" />
      </div>
    </div>

    <div class="scope">
      <span id="scope-label" class="scope-label tt-caps">Groups of endings</span>
      <div class="presets" role="group" aria-labelledby="scope-label">
        <PageHint v-for="group in TLD_GROUPS" :key="group.key" v-slot="{ props: trigger }" :text="group.blurb">
          <Toggle
            v-bind="trigger"
            class="preset"
            :pressed="PRESSED[groupState(group)]"
            @pressed-change="pressed => setGroup(group, pressed)"
          >
            <span class="preset-letter" aria-hidden="true">{{ GROUP_LETTERS[group.key] }}</span>
            {{ group.label }}
            <span class="preset-count">
              {{ groupState(group) === 'some' ? `${countInGroup(group)}/${group.tlds.length}` : group.tlds.length }}
            </span>
          </Toggle>
        </PageHint>
      </div>
    </div>

    <div v-if="recent.length" class="recent">
      <span class="recent-label tt-caps">Recent</span>
      <Button
        v-for="label in recent"
        :key="label"
        class="recent-chip mono"
        :disabled="checking"
        :aria-label="`search ${label} again`"
        @click="run(label)"
      >
        {{ label }}
      </Button>
      <Button class="tt-link recent-clear" aria-label="clear recent names" @click="emit('clearRecent')">clear</Button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { Input } from '@ui-sdk/vue/input'
import { useShortcut } from '@ui-sdk/vue/shortcuts'
import type { GroupState, SearchForm } from '~/composables/useSearchForm'
import { GROUP_LETTERS, TLD_GROUPS } from '~/utils/resultPresentation'

const props = defineProps<{
  form: SearchForm
  recent: string[]
  checking: boolean
  // How far the running check is.
  done: number
  total: number
  // Checks what the form holds, or this name with the chosen endings. Resolves
  // when the check ends, so the button stays busy until then.
  run: (name?: string) => Promise<void>
  stop: () => void
}>()

const emit = defineEmits<{ clearRecent: [] }>()

const {
  name,
  endings,
  orderedEndings,
  count,
  visibleProblem,
  canSubmit,
  note,
  isPlainName,
  countInGroup,
  groupState,
  setGroup,
} = props.form

const PLACEHOLDER = 'yourname'
// Past this length the inline ending preview would run into the clear button.
const SUFFIX_MAX_CHARS = 16
const PRESSED: Record<GroupState, boolean | 'mixed'> = { all: true, some: 'mixed', none: false }

const input = useTemplateRef<InstanceType<typeof Input>>('input')
const inputElement = () => input.value?.$el as HTMLInputElement | undefined

const typedLength = computed(() => name.value.length || PLACEHOLDER.length)
const showsSuffix = computed(
  () => endings.value.length > 0 && isPlainName.value && typedLength.value <= SUFFIX_MAX_CHARS,
)

const handleCheck = async (event: MouseEvent) => {
  event.preventDefault()
  await props.run()
  if (visibleProblem.value) inputElement()?.focus()
}

const useSuggestion = (suggestion: string) => {
  name.value = suggestion
  inputElement()?.focus()
}

// "/" goes to the search from anywhere, like in most search-first tools.
useShortcut(
  '/',
  () => {
    inputElement()?.focus()
    inputElement()?.select()
  },
  { description: 'Go to the name field' },
)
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
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper-hi),
    inset 0 0 0 3px var(--tt-ink);
}

.field-input:focus-visible {
  outline: 2px solid var(--tt-biro);
  outline-offset: 3px;
}

.search-field[data-invalid] .field-input {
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

/* A running check is no dead end, so the button counts instead of fading. */
.go.busy {
  cursor: progress;
  font-variant-numeric: tabular-nums;
}

.stop {
  flex: 0 1 auto;
  min-width: 178px;
  min-height: 52px;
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
  transition:
    background-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease;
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
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper),
    inset 0 0 0 2.5px var(--tt-ink);
}

.preset[data-pressed] {
  color: var(--tt-paper);
  background: var(--tt-ink);
}

.preset[data-pressed] .preset-letter,
.preset[data-mixed] .preset-letter {
  border-color: var(--tt-red);
  color: var(--tt-on-red);
  background: var(--tt-red);
}

.preset[data-pressed] .preset-count {
  color: var(--tt-paper);
  opacity: 0.7;
}

.preset[data-pressed]:hover {
  box-shadow: inset 0 0 0 1.5px var(--tt-paper);
}

/* Half picked: a second line inside, like a pressed box. */
.preset[data-mixed] {
  box-shadow:
    inset 0 0 0 1.5px var(--tt-paper),
    inset 0 0 0 2.5px var(--tt-ink);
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
  box-shadow:
    inset 0 0 0 1.2px var(--tt-paper),
    inset 0 0 0 2.2px var(--tt-ink);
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
  .stop,
  .endings {
    width: 100%;
    flex-basis: 100%;
  }
}
</style>

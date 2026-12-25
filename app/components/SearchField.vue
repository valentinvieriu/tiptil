<template>
  <!-- One field: a name to check, or a few words to find names for. -->
  <form novalidate @submit.prevent>
    <div class="line">
      <Field class="field" :invalid="visibleProblem ? true : undefined">
        <!-- The same words whatever the button does, so that a tool can find the field. -->
        <FieldLabel class="visually-hidden">Name, or a few words</FieldLabel>
        <Textarea
          ref="input"
          v-model:value="name"
          auto-resize
          rows="1"
          class="field-input mono"
          :maxlength="MAX_LENGTH"
          :placeholder="isAssistantReady ? 'a name, or what you are naming' : 'yourname'"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
          @input="editCount++"
          @keydown.enter="pressGo"
        />
        <kbd v-if="!name" class="field-kbd" aria-hidden="true">/</kbd>
        <Button v-else class="field-clear" aria-label="Clear the field" data-agent-hidden @click="clear">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </Button>
      </Field>

      <!-- New text gets a new button, because a button waits until its own press is done. -->
      <Button
        :key="editCount"
        ref="go"
        type="submit"
        class="tt-btn tt-btn-ink go"
        :class="{ busy: isBusy }"
        :disabled="!canSubmit"
        :pending-announcement="isSuggesting ? 'Looking for names' : 'Checking'"
        @click="handleGo"
      >
        {{ buttonText }}
      </Button>
    </div>

    <div class="under">
      <p v-if="visibleProblem" class="note error" role="alert">
        {{ visibleProblem.message }}
        <template v-if="visibleProblem.suggestions.length">
          Try
          <template v-for="(suggestion, index) in visibleProblem.suggestions" :key="suggestion">
            <Button class="inline-suggestion mono" @click="session.run(suggestion)">{{ suggestion }}</Button
            >{{ index < visibleProblem.suggestions.length - 1 ? ' or ' : '.' }}
          </template>
        </template>
      </p>
      <p v-else-if="offersAssistant" class="note">
        {{ note }} For new names from a description,
        <Button class="note-link" @click="openPanel({ name: 'settings' })">connect your own AI model</Button>.
      </p>
      <p v-else-if="note" class="note">{{ note }}</p>
      <slot />
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import { useShortcut } from '@ui-sdk/vue/shortcuts'
import type { PageSession } from '~/composables/useSearchSession'
import { isDescription } from '~/utils/domainInput'
import { openPanel } from '~/utils/panel'
import { joinNames } from '~/utils/resultPresentation'
import { isStateHash } from '~/utils/urlState'

const props = defineProps<{ session: PageSession }>()

// A long sentence, or a list of names. More would only slow a model down.
const MAX_LENGTH = 600

const { form, sheet, naming, searched, isChecking, done, total } = props.session
const { name, count, isList, isPhrase, labels, visibleProblem, canSubmit } = form
const { isAssistantReady } = props.session.settings

const input = useTemplateRef<ComponentPublicInstance>('input')
const go = useTemplateRef<ComponentPublicInstance>('go')
const inputElement = () => input.value?.$el as HTMLTextAreaElement | undefined

const editCount = ref(0)
const text = computed(() => name.value.trim().replace(/\s+/g, ' '))
const isStart = computed(() => sheet.blocks.value.length === 0)
// The AI model answers this text.
const isSuggesting = computed(() => isPhrase.value && isAssistantReady.value)
// The sheet has names for this text already.
const isKnownPhrase = computed(() =>
  sheet.blocks.value.some(block => block.kind !== 'name' && block.text === text.value),
)

const isFinding = computed(() => naming.running.value?.text === text.value && !naming.running.value.like)
const isCheckingThis = computed(() => isChecking.value && searched.value.join() === labels.value.join())
const isBusy = computed(() => (isSuggesting.value ? isFinding.value : isCheckingThis.value))

const counted = (value: number, one: string) => `${value} ${value === 1 ? one : `${one}s`}`

const buttonText = computed(() => {
  if (isSuggesting.value) return isFinding.value ? 'finding names…' : 'suggest names'
  if (isCheckingThis.value) return `checking ${done.value} of ${total.value}`
  if (props.session.isAnswered(labels.value)) return 'check again'
  return (isList.value || isPhrase.value) && labels.value.length > 0
    ? `check ${counted(labels.value.length, 'name')}`
    : `check ${counted(count.value, 'ending')}`
})

const offersAssistant = computed(
  () => isPhrase.value && !isAssistantReady.value && !isKnownPhrase.value && isDescription(name.value),
)

const note = computed(() => {
  if (count.value === 0) return 'Choose at least one ending.'
  if (form.note.value) return form.note.value
  if (isPhrase.value) {
    if (isKnownPhrase.value) return ''
    if (!isAssistantReady.value) {
      return `A name has no spaces, so tiptil checks ${joinNames(labels.value)}. For separate names, put a comma between them.`
    }
    return isDescription(name.value) || labels.value.length === 0
      ? 'You get names that fit. Each one is checked before you see it.'
      : `${joinNames(labels.value)} ${labels.value.length === 1 ? 'is' : 'are'} checked first.`
  }
  return isStart.value && !isList.value
    ? 'One name, or several with commas between them. Nothing goes into a domain shop’s search box.'
    : ''
})

const pressGo = (event: KeyboardEvent) => {
  // Enter also confirms a word in some input methods.
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  ;(go.value?.$el as HTMLButtonElement | undefined)?.click()
}

const hasFinePointer = () => window.matchMedia('(pointer: fine)').matches

const handleGo = async (event: MouseEvent) => {
  event.preventDefault()
  const hadFocus = document.activeElement === inputElement()
  const running = props.session.run()
  await nextTick()
  if (visibleProblem.value) inputElement()?.focus()
  // On a phone, the keyboard would cover the answer.
  else if (!hasFinePointer()) inputElement()?.blur()
  // The next name can be typed at once, over this one.
  else if (hadFocus) inputElement()?.select()
  await running
}

const clear = () => {
  name.value = ''
  inputElement()?.focus()
}

// The page has one purpose, so a visitor with a keyboard can start to type. A
// phone would open its keyboard over the page.
onMounted(async () => {
  // After the page has read its link and the sheet of this tab.
  await nextTick()
  const isFree = !document.activeElement || document.activeElement === document.body
  if (isStart.value && isFree && hasFinePointer() && !isStateHash(location.hash)) {
    inputElement()?.focus({ preventScroll: true })
  }
})

// The sheet was emptied, and the button that did it is gone.
watch(isStart, async isEmpty => {
  if (!isEmpty || !hasFinePointer()) return
  await nextTick()
  inputElement()?.focus({ preventScroll: true })
})

// "/" goes to the search from anywhere, like in most search-first tools.
useShortcut(
  '/',
  () => {
    inputElement()?.focus()
    inputElement()?.select()
  },
  { description: 'Go to the search field' },
)
</script>

<style scoped>
.line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--ds-gap-inline);
}

.field {
  position: relative;
}

.field-input {
  display: block;
  width: 100%;
  min-height: 60px;
  max-height: 200px;
  padding: 14px 56px 14px 18px;
  border: var(--ds-border-panel);
  border-radius: var(--ds-radius-control);
  color: var(--ds-ink-1);
  background: var(--ds-surface-raised);
  font-size: var(--ds-text-2xl);
  line-height: 28px;
  resize: none;
}

.field-input:focus {
  outline: none;
  box-shadow:
    inset 0 0 0 2px var(--ds-surface-raised),
    inset 0 0 0 3.5px var(--ds-ink-1);
}

.field-input:focus-visible {
  outline: 2px solid var(--ds-focus);
  outline-offset: 3px;
}

.field[data-invalid] .field-input {
  border-color: var(--ds-danger);
}

.field-kbd {
  position: absolute;
  top: 18px;
  right: 16px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1.5px solid var(--ds-ink-3);
  border-radius: var(--ds-radius-chip);
  color: var(--ds-ink-2);
  font-family: var(--ds-font-mono);
  font-size: var(--ds-text-sm);
  pointer-events: none;
}

.field-input:focus ~ .field-kbd {
  display: none;
}

.field-clear {
  position: absolute;
  top: 8px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-2);
  background: none;
  cursor: pointer;
}

.field-clear:hover {
  color: var(--ds-ink-1);
}

.field-clear svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.go {
  min-width: 220px;
  min-height: 60px;
  font-size: var(--ds-text-lg);
}

/* A running check is no dead end, so the button counts instead of fading. */
.go.busy {
  cursor: progress;
  font-variant-numeric: tabular-nums;
}

.under {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  align-items: center;
  justify-content: space-between;
  min-height: 24px;
  margin: 6px 0 14px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-base);
}

.note {
  margin: 0;
  overflow-wrap: anywhere;
}

.note.error {
  color: var(--ds-danger);
}

.inline-suggestion {
  padding: 0 3px;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: inherit;
  text-decoration: underline;
  text-decoration-color: var(--ds-pen);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 3px;
  cursor: pointer;
}

/* No keyboard, no shortcut. */
@media (pointer: coarse) {
  .field-kbd {
    display: none;
  }
}

@media (max-width: 640px) {
  .line {
    grid-template-columns: minmax(0, 1fr);
  }

  .field-input {
    min-height: 56px;
    padding: 12px 50px 12px 14px;
    font-size: var(--ds-text-lg);
  }

  .field-kbd {
    top: 16px;
  }

  .field-clear {
    top: 6px;
    right: 4px;
  }

  .go {
    min-height: 52px;
  }
}
</style>

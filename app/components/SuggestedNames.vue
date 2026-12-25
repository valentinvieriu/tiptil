<template>
  <!-- Names that came together: suggested, joined from the visitor's words, or compared by an agent. -->
  <section ref="root" class="names" :class="{ nested }" :aria-label="title">
    <header class="names-head">
      <h2>{{ heading }} <strong>{{ block.text }}</strong></h2>
    </header>

    <p class="visually-hidden" role="status">{{ announcement }}</p>
    <div v-if="block.run" ref="report" class="report" tabindex="-1">
      <div v-if="isRunning" class="working">
        <p class="working-title tt-display">{{ block.run.phase === 'checking' ? 'Checking' : 'Thinking' }}</p>
        <!-- The latest thoughts stay in view until the visitor scrolls back to read. -->
        <ScrollArea class="working-text" stick-to-end>
          <ScrollAreaViewport class="working-view" role="region" aria-label="what the AI model thinks">
            <ScrollAreaContent>
              <p>
                {{ block.run.thoughts }}
                <strong v-if="block.run.phase === 'checking'">{{ block.run.step }}</strong>
                <span v-else class="caret" aria-hidden="true"></span>
              </p>
            </ScrollAreaContent>
          </ScrollAreaViewport>
        </ScrollArea>
        <Button class="tt-btn" aria-label="stop the suggestions" @click="naming.stop()">
          <span class="stop-icon" aria-hidden="true"></span>
          stop
        </Button>
      </div>

      <template v-else>
        <p v-if="block.run.problem" class="says">
          <strong>{{ block.run.problem }}</strong>
          {{ hasOwnWords ? 'tiptil checked your words, joined.' : '' }}
          <Button class="note-link" @click="openPanel({ name: 'settings' })">Look at the settings</Button>
        </p>
        <p v-else-if="answer.length" class="says">
          <template v-for="(part, index) in answer" :key="index">
            <strong v-if="part.isName" class="mono">{{ part.text }}</strong>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>
        <Button
          v-if="thoughts"
          class="tt-link"
          :aria-expanded="isPanelOpen(thoughts)"
          :aria-label="`what it thought: ${nested ? 'names like ' : ''}${block.text}`"
          @click="togglePanel(thoughts)"
        >
          what it thought
        </Button>
      </template>
    </div>

    <template v-for="group in groups" :key="group.title">
      <h3 v-if="group.title" class="group-title tt-caps">{{ group.title }}</h3>
      <NameRow v-for="item in group.names" :key="item.label" :session="session" :label="item.label" :why="item.why" />
    </template>
    <template v-if="isRunning">
      <div v-for="index in blankRows" :key="index" class="sheet-row blank" aria-hidden="true"></div>
    </template>

    <footer v-if="canAskMore || hopeless.length" class="names-foot">
      <template v-if="canAskMore">
        <Button
          v-for="what in MORE_KEYS"
          :key="what"
          class="tt-btn tt-btn-sm"
          :aria-label="`${what}: ${block.text}`"
          @click="naming.more(block, what)"
        >
          {{ what }}
        </Button>
      </template>
      <p v-if="hopeless.length">
        Nothing free {{ hopelessScope }}:
        <!-- Opening one checks its other endings. -->
        <Button
          v-for="label in hopeless"
          :key="label"
          class="hopeless mono"
          :aria-label="`open ${label}`"
          @click="session.toggleName(label)"
          >{{ label }}</Button
        >
      </p>
    </footer>
    <p v-if="offersAssistant" class="says">
      To get new names from a description,
      <Button class="note-link" @click="openPanel({ name: 'settings' })">connect your own AI model</Button>.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { NamesBlock, SheetName } from '~/composables/useNameSheet'
import { MORE_NAMES, OWN_WORDS, SAME_FEEL, type MoreNames } from '~/composables/useNaming'
import type { PageSession } from '~/composables/useSearchSession'
import { MAX_COMPARED_ENDINGS } from '~/config/appConfig'
import { splitAnswer } from '~/utils/answerParts'
import { isDescription } from '~/utils/domainInput'
import { isPanelOpen, openPanel, togglePanel, type PanelView } from '~/utils/panel'
import { isFreeTone, joinNames } from '~/utils/resultPresentation'

const props = defineProps<{
  session: PageSession
  block: NamesBlock
  // It stands under the row of the name that it is like.
  nested?: boolean
}>()

const HEADINGS: Record<NamesBlock['kind'], string> = {
  words: 'Your words, joined:',
  ideas: 'Names for',
  compared: 'Compared by an agent',
}
const MORE_KEYS = Object.keys(MORE_NAMES) as MoreNames[]
// The sheet keeps this many rows while the first names are on their way.
const EXPECTED_ROWS = 6

const { naming, checks, sheet, form, openName } = props.session
const { isAssistantReady } = props.session.settings

const isRunning = computed(() => naming.isRunning(props.block))
const heading = computed(() => (props.nested ? 'Names like' : HEADINGS[props.block.kind]))
const title = computed(() => `${heading.value} ${props.block.text}`.trim())

// --- Which names get a row ---

type Verdict = 'show' | 'wait' | 'hopeless'

/** A suggestion gets a row when it has a free ending, or when DNS cannot rule that out. */
const judge = (label: string): Verdict => {
  if (props.block.kind !== 'ideas' || openName.value === label) return 'show'
  const tones = form.orderedEndings.value
    .map(tld => checks.getTone(`${label}${tld}`))
    .filter(tone => tone !== 'skipped')
  if (tones.some(isFreeTone)) return 'show'
  if (tones.includes('pending')) return 'wait'
  return tones.length === 0 || tones.some(tone => tone === 'unclear' || tone === 'error') ? 'show' : 'hopeless'
}

const verdicts = computed(() => new Map(props.block.names.map(({ label }) => [label, judge(label)])))
const hopeless = computed(() =>
  props.block.names.flatMap(({ label }) => (verdicts.value.get(label) === 'hopeless' ? [label] : [])),
)
// Only the first few endings were asked about, so the line must not claim more.
const hopelessScope = computed(() => {
  const asked = form.orderedEndings.value.filter(tld =>
    hopeless.value.some(label => checks.getTone(`${label}${tld}`) !== 'skipped'),
  )
  return asked.length > MAX_COMPARED_ENDINGS ? `with ${asked.length} endings` : `with ${joinNames(asked)}`
})
const shown = computed(() => props.block.names.filter(({ label }) => verdicts.value.get(label) === 'show'))

// What was asked for last stands on top. "Close to yours" stays above "Same feel".
const groups = computed(() => {
  const byTitle = new Map<string, SheetName[]>()
  shown.value.forEach(item => byTitle.set(item.group, [...(byTitle.get(item.group) ?? []), item]))
  const all = Array.from(byTitle, ([name, names]) => ({ title: name, names }))
  const added = all.filter(group => group.title in MORE_NAMES)
  const first = all.filter(group => !(group.title in MORE_NAMES))
  return [...added.reverse(), ...first.sort((a, b) => Number(a.title === SAME_FEEL) - Number(b.title === SAME_FEEL))]
})

const blankRows = computed(() => Math.max(0, (props.nested ? 3 : EXPECTED_ROWS) - shown.value.length))

// --- What the model says ---

const thoughts = computed<PanelView | null>(() =>
  !isRunning.value && props.block.run?.thoughts.trim() ? { name: 'thoughts', block: props.block } : null,
)
const answer = computed(() => splitAnswer(props.block.run?.answer ?? '', sheet.labels.value))
const hasOwnWords = computed(() => props.block.names.some(({ group }) => group === OWN_WORDS))
const canAskMore = computed(() => props.block.kind === 'ideas' && isAssistantReady.value && !naming.isBusy.value)
const offersAssistant = computed(
  () => props.block.kind === 'words' && !isAssistantReady.value && isDescription(props.block.text),
)

const announcement = computed(() => {
  const { run } = props.block
  if (!run) return ''
  if (isRunning.value) return run.phase === 'checking' ? run.step : 'Thinking'
  return run.problem || `${shown.value.length} names with a free or unsure ending. ${run.answer}`
})

// --- Focus ---

// The button that starts a run, and the one that stops it, are gone afterwards.
const root = useTemplateRef<HTMLElement>('root')
const report = useTemplateRef<HTMLElement>('report')
watch(isRunning, async () => {
  const hadFocus = root.value?.contains(document.activeElement)
  await nextTick()
  if (hadFocus && !root.value?.contains(document.activeElement)) report.value?.focus({ preventScroll: true })
})
</script>

<style scoped>
.names {
  position: relative;
}

.names-head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
  align-items: baseline;
  padding: 22px 0 9px;
  border-bottom: var(--ds-border-panel);
}

.names-head h2 {
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-lg);
  font-weight: var(--ds-weight-regular);
  overflow-wrap: anywhere;
}

.names-head strong {
  color: var(--ds-ink-1);
}

.report:focus {
  outline: none;
}

.working {
  display: grid;
  grid-template-columns: var(--sheet-name) minmax(0, 1fr) auto;
  align-items: start;
  padding: 20px 0 18px;
  border-bottom: 1.5px dashed var(--ds-ink-1);
}

.working-title {
  margin: 0;
  font-size: var(--ds-text-3xl);
}

.working-text {
  position: relative;
  max-width: 72ch;
  height: 106px;
  margin-right: 24px;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-lg);
  line-height: 26.5px;
}

/* A line at the edge fades while there is more to read behind it. */
.working-view {
  --scroll-area-overflow-y-start: inherit;
  --scroll-area-overflow-y-end: inherit;
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  mask-image: linear-gradient(
    transparent,
    var(--ds-ink-1) min(26px, var(--scroll-area-overflow-y-start)),
    var(--ds-ink-1) calc(100% - min(26px, var(--scroll-area-overflow-y-end))),
    transparent
  );
}

.working-text p {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.working-text strong {
  color: var(--ds-ink-1);
}

.caret {
  display: inline-block;
  width: 0.5em;
  height: 1.05em;
  vertical-align: -0.18em;
  background: var(--ds-pen);
}

.stop-icon {
  width: 10px;
  height: 10px;
  border-radius: 1px;
  background: currentColor;
}

.says {
  max-width: 84ch;
  margin: 0;
  padding: 14px 0 6px;
  font-size: var(--ds-text-lg);
  overflow-wrap: anywhere;
}

.says .mono {
  font-weight: var(--ds-weight-semibold);
  text-decoration: underline;
  text-decoration-color: var(--ds-pen);
  text-underline-offset: 4px;
}

.group-title {
  margin: 0;
  padding: 18px 0 5px;
  font-size: var(--ds-text-sm);
}

.blank {
  height: 61px;
}

.names-foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-gap-inline) var(--ds-gap-group);
  align-items: center;
  padding: 14px 0 10px;
  color: var(--ds-ink-3);
  font-size: var(--ds-text-sm);
}

.names-foot p {
  margin: 0;
}

.hopeless {
  min-height: 32px;
  margin-right: 10px;
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font-size: inherit;
  text-decoration: line-through;
  text-decoration-color: var(--ds-pencil);
  overflow-wrap: anywhere;
  cursor: pointer;
}

.hopeless:hover {
  color: var(--ds-ink-1);
}

/* Under the name that these are like. The line at the side says how far they go. */
.nested .names-head {
  padding: 14px 0 0;
  border: 0;
}

.nested {
  margin-bottom: 18px;
  padding-left: 26px;
  --sheet-name: 274px;
}

.nested::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 8px;
  border-left: var(--ds-border-control);
}

@media (max-width: 1180px) {
  .working {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--ds-gap-inline);
  }

  .working-text {
    grid-row: 2;
    grid-column: 1 / -1;
    margin: 0;
    font-size: var(--ds-text-md);
  }

  .nested {
    padding-left: 18px;
  }

  .nested::before {
    left: 0;
  }
}

@media (max-width: 640px) {
  .names-foot .tt-btn {
    min-height: 40px;
  }
}
</style>

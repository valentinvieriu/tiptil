<template>
  <div>
    <div :id="`name-${label}`" class="sheet-row sheet-grid name-row" :class="{ open: isOpen }" tabindex="-1">
      <div class="who">
        <div class="who-text">
          <Button
            class="name mono"
            :aria-expanded="isOpen"
            :aria-label="`open ${label}`"
            @click="session.toggleName(label)"
          >
            {{ label }}
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6L8 10.5 12.5 6" /></svg>
          </Button>
          <p v-if="why" class="why">{{ why }}</p>
        </div>
        <Button
          v-if="tally.waiting > 0 && isOpen && session.searched.value.length < 2"
          class="tt-link"
          @click="session.stop()"
          >stop</Button
        >
        <span class="tally tt-caps" :class="{ some: tally.free > 0 && !tally.waiting }">{{
          describeTally(tally)
        }}</span>
        <Button
          class="remove"
          :aria-label="`take ${label} off the sheet`"
          title="Take it off the sheet"
          @click="remove"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </Button>
      </div>

      <!-- One stop for the Tab key. The arrow keys go from ending to ending. A single hidden
           button would hide the whole toolbar from agents, so only a closed row hides them. -->
      <Toolbar class="sheet-cells in-columns" :aria-label="`Endings of ${label}`">
        <NameStamp
          v-for="tld in layout.columns"
          :key="tld"
          :class="{ minor: !isOpen && !leading.has(tld) }"
          :session="session"
          :label="label"
          :tld="tld"
        />
        <ToolbarButton
          v-for="fold in folds"
          :key="fold.key"
          class="fold tt-caps"
          :class="{ some: fold.free > 0 }"
          :data-agent-hidden="isOpen ? undefined : ''"
          :aria-label="`${fold.text}, ${fold.label} endings of ${label}`"
          @click="showFold(fold.key)"
        >
          {{ fold.text }}
        </ToolbarButton>
      </Toolbar>
    </div>

    <NameDetails v-if="showsDetails" :session="session" :label="label" />
    <template v-if="!flat">
      <SuggestedNames v-for="block in likeThis" :key="block.id" :session="session" :block="block" nested />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { toast } from '@ui-sdk/vue/toast'
import type { NamesBlock } from '~/composables/useNameSheet'
import type { PageSession } from '~/composables/useSearchSession'
import { reveal } from '~/utils/jumpTo'
import { countTones, describeTally } from '~/utils/resultGroups'
import { isFreeTone } from '~/utils/resultPresentation'

const props = defineProps<{
  session: PageSession
  label: string
  why?: string
  // In a sorted sheet, the names like this one have rows of their own.
  flat?: boolean
}>()

// A closed row on a phone has room for this many stamps.
const MAX_LEADING = 5
const DETAILS_DELAY_MS = 1500

const { layout, blocks } = props.session.sheet
const { orderedEndings } = props.session.form

const isOpen = computed(() => props.session.openName.value === props.label)

const toneOf = (tld: string) => props.session.checks.getTone(`${props.label}${tld}`)
const tally = computed(() => countTones(orderedEndings.value.map(toneOf)))

const folds = computed(() =>
  layout.value.folds.map(fold => {
    const counts = countTones(fold.tlds.map(toneOf))
    const text = counts.waiting > 0 ? '…' : counts.skipped ? 'look up' : describeTally(counts)
    return { ...fold, free: counts.free, text }
  }),
)

/** The first ending, then the free ones: what a small screen shows of a closed row. */
const leading = computed(() => {
  const [first = '', ...rest] = layout.value.columns
  const free = rest.filter(tld => isFreeTone(toneOf(tld)))
  return new Set([first, ...free, ...rest.filter(tld => !free.includes(tld))].slice(0, MAX_LEADING))
})

/** Shows the endings that share this column. They stand under the open row. */
const showFold = async (key: string) => {
  if (!isOpen.value) await props.session.toggleName(props.label)
  await reveal(`fold-${key}`)
}

const likeThis = computed(() =>
  blocks.value.filter((block): block is NamesBlock => block.kind === 'ideas' && block.like === props.label),
)

const allRows = () => Array.from(document.querySelectorAll<HTMLElement>('.name-row'))

const remove = async () => {
  const place = allRows().findIndex(({ id }) => id === `name-${props.label}`)
  const undo = props.session.removeName(props.label)
  toast(`${props.label} is off the sheet`, { action: { label: 'Undo', onAction: undo } })
  // The pressed button is gone, so the focus goes to the row that took its place.
  await nextTick()
  const rows = allRows()
  ;(rows[place] ?? rows.at(-1))?.focus({ preventScroll: true })
}

// The details wait until the check is done, so that they do not change under the
// visitor's eyes. A domain with broken nameservers can take many seconds, and
// then they go ahead.
const showsDetails = ref(false)
let detailsTimer: ReturnType<typeof setTimeout> | undefined
watch(
  [isOpen, props.session.isOpenChecking],
  ([open, checking]) => {
    clearTimeout(detailsTimer)
    showsDetails.value = open && (showsDetails.value || !checking)
    if (open && checking) detailsTimer = setTimeout(() => (showsDetails.value = true), DETAILS_DELAY_MS)
  },
  { immediate: true },
)
onUnmounted(() => clearTimeout(detailsTimer))
</script>

<style scoped>
.name-row {
  /* The head of the sheet stays on top. */
  scroll-margin: 60px 0 20px;
}

.name-row:focus {
  outline: none;
}

.name-row.open {
  border-bottom-color: transparent;
}

.who {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
  min-width: 0;
  padding-right: 12px;
}

.who-text {
  min-width: 0;
}

.name {
  display: flex;
  gap: var(--ds-gap-inline);
  align-items: center;
  max-width: 100%;
  min-height: 32px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-1);
  background: none;
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-snug);
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--ds-rule);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 5px;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.name:hover {
  text-decoration-color: var(--ds-ink-1);
}

.name svg {
  flex: none;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.open .name svg {
  transform: rotate(180deg);
}

.why {
  margin: 0;
  color: var(--ds-ink-2);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}

.tally {
  margin-left: auto;
  color: var(--ds-ink-3);
  font-size: var(--ds-text-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.tally.some,
.fold.some {
  color: var(--ds-pen);
}

/* It keeps its place, and shows when the row is in use. */
.remove {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 32px;
  padding: 0;
  border: 0;
  color: var(--ds-ink-3);
  background: none;
  opacity: 0;
  cursor: pointer;
  transition: opacity var(--ds-duration-fast) ease;
}

.name-row:is(:hover, :focus-within, .open) .remove {
  opacity: 1;
}

.remove:hover {
  color: var(--ds-ink-1);
}

.remove svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.fold {
  height: 36px;
  padding: 0 4px;
  border: var(--ds-border-control);
  border-radius: var(--ds-radius-stamp);
  color: var(--ds-ink-3);
  background: none;
  font-size: var(--ds-text-sm);
  white-space: nowrap;
  cursor: pointer;
}

.fold:hover {
  outline: 1.5px solid var(--ds-ink-1);
  outline-offset: 2px;
}

@media (max-width: 1180px) {
  .who {
    padding-right: 0;
  }
}

/* No hover: a closed row shows no button that nobody can see coming. */
@media (pointer: coarse) {
  .name-row:not(.open) .remove {
    display: none;
  }

  .remove {
    width: 44px;
    height: 44px;
    margin: -6px -14px -6px 0;
  }
}

@media (max-width: 640px) {
  .minor,
  .name-row:not(.open) .fold {
    display: none;
  }

  .name {
    min-height: 40px;
  }
}
</style>

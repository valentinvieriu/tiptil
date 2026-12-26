import { computed, reactive, ref } from 'vue'
import type { CheckOptions, NameChecks } from '~/composables/useNameChecks'
import { findNameProblem, type SearchForm } from '~/composables/useSearchForm'
import {
  DEFAULT_COMPARED_ENDINGS,
  MAX_COMPARED_ENDINGS,
  MAX_COMPARED_NAMES,
  MAX_DOMAINS_AT_ONCE,
} from '~/config/appConfig'
import { parseDomainInput, toKnownEnding } from '~/utils/domainInput'
import { compareTlds, isFreeTone } from '~/utils/resultPresentation'
import { splitColumns } from '~/utils/sheetColumns'

export interface NameIdea {
  name: string
  // One line on why it fits.
  why?: string
}

export interface SheetName {
  label: string
  why: string
  // The heading it stands under, or an empty string.
  group: string
}

/** What the visitor's AI model does, or did, for a block of names. */
export interface NamingRun {
  // What the visitor asked for: the first names, or one of the buttons for more.
  asked: string
  phase: 'thinking' | 'checking' | 'done'
  // What it does with a tool right now, in the words of the page.
  step: string
  thoughts: string
  answer: string
  // Why it stopped without an answer.
  problem: string
}

/**
 * Names that came together:
 * - words: the visitor's own words, joined.
 * - ideas: what the AI model suggested for a text, or for a name (`like`).
 * - compared: what an agent asked to see side by side.
 */
export interface NamesBlock {
  id: number
  kind: 'words' | 'ideas' | 'compared'
  text: string
  // The name on the sheet that these are like. The block stands under its row.
  like?: string
  names: SheetName[]
  run?: NamingRun
  // The runs before this one, oldest first. What it thought then stays readable.
  earlier?: NamingRun[]
}

export interface NameBlock {
  id: number
  kind: 'name'
  label: string
}

export type SheetBlock = NameBlock | NamesBlock

export interface CompareOutcome {
  labels: string[]
  endings: string[]
  // Names that cannot be a domain, with the reason.
  invalid: Array<{ name: string; reason: string }>
  // Endings tiptil does not check.
  ignored: string[]
}

export interface CompareOptions {
  signal?: AbortSignal
  // Where the names go. Left out, they go to the names an agent compares.
  block?: NamesBlock
  group?: (label: string) => string
}

// Put each removed item before its old neighbour, leaving later additions and
// removals alone. The field, the sheet and a group of suggestions use the same order.
export const restoreRemoved = <T>(before: T[], kept: T[], current: T[]): T[] => {
  const next = [...current]
  let index = next.length
  for (let i = before.length - 1; i >= 0; i--) {
    const item = before[i]!
    const at = next.indexOf(item)
    if (at >= 0) index = at
    else if (!kept.includes(item)) next.splice(index, 0, item)
  }
  return next
}

/**
 * The sheet: every name of this visit is a row, and every chosen ending a
 * column. It does not matter whether the visitor typed a name, the AI model
 * suggested it, or an agent asked about it. The latest names stand on top, and
 * a name has only one row.
 */
export const useNameSheet = ({ checks, form }: { checks: NameChecks; form: SearchForm }) => {
  const blocks = ref<SheetBlock[]>([])
  let lastId = 0

  const layout = computed(() => splitColumns(form.endings.value))
  const labelsOf = (block: SheetBlock) =>
    block.kind === 'name' ? [block.label] : block.names.map(({ label }) => label)
  const labels = computed(() => blocks.value.flatMap(labelsOf))
  const has = (label: string): boolean => labels.value.includes(label)

  /** Gives each name a row of its own on top, in this order, unless it is on the sheet already. */
  const addSearched = (names: string[]) => {
    const added = names.filter(label => !has(label)).map(label => ({ id: ++lastId, kind: 'name' as const, label }))
    if (added.length > 0) blocks.value = [...added, ...blocks.value]
  }

  /** Undo only the rows removed by this action. Other removals may still have an Undo on screen. */
  const remove = (change: () => void): (() => void) => {
    const before = blocks.value
    const groups = before.flatMap(block => (block.kind === 'name' ? [] : [{ block, names: block.names }]))
    const all = labels.value
    change()
    const kept = blocks.value
    const removed = new Set(all.filter(label => !has(label)))
    return () => {
      // If the visitor searched for the same name again, keep just one row.
      const standalone = new Set(
        before.flatMap(block => (block.kind === 'name' && removed.has(block.label) ? [block.label] : [])),
      )
      const current = blocks.value.filter(block => block.kind !== 'name' || !standalone.has(block.label))
      const shown = new Set(current.flatMap(labelsOf))
      for (const { block, names } of groups) {
        const keptNames = names.filter(name => !removed.has(name.label) || shown.has(name.label))
        block.names = restoreRemoved(names, keptNames, current.includes(block) ? block.names : [])
      }
      blocks.value = restoreRemoved(before, kept, current).filter(
        block =>
          current.includes(block) ||
          (block.kind === 'name' ? !shown.has(block.label) : block.names.length || block.run),
      )
    }
  }

  /** Without the names that are like one that is gone, and the names like those. */
  const dropOrphans = (all: SheetBlock[]): SheetBlock[] => {
    const present = new Set(all.flatMap(labelsOf))
    const kept = all.filter(block => block.kind === 'name' || !block.like || present.has(block.like))
    return kept.length === all.length ? kept : dropOrphans(kept)
  }

  /** Takes a name off the sheet, with the names that are like it. Returns the way back. */
  const removeName = (label: string) =>
    remove(() => {
      for (const block of blocks.value) {
        if (block.kind !== 'name') block.names = block.names.filter(name => name.label !== label)
      }
      blocks.value = dropOrphans(
        blocks.value.filter(block =>
          block.kind === 'name' ? block.label !== label : block.names.length > 0 || block.run,
        ),
      )
    })

  /** Empties the sheet. Returns the way back. */
  const clear = () =>
    remove(() => {
      blocks.value = []
    })

  /** Puts blocks back, such as those from before a reload. */
  const restore = (saved: SheetBlock[]) => {
    blocks.value = saved
    lastId = Math.max(lastId, ...saved.map(({ id }) => id))
  }

  const addBlock = (block: Pick<NamesBlock, 'kind' | 'text' | 'like' | 'run'>): NamesBlock => {
    const added = reactive<NamesBlock>({ ...block, id: ++lastId, names: [] })
    blocks.value = [added, ...blocks.value]
    return added
  }

  const removeBlock = (block: NamesBlock) => {
    blocks.value = blocks.value.filter(({ id }) => id !== block.id)
  }

  /** The names an agent compares share one block, as long as it is on top. */
  const comparedBlock = (): NamesBlock => {
    const [top] = blocks.value
    return top?.kind === 'compared' ? top : addBlock({ kind: 'compared', text: '' })
  }

  // A name moves here from other names, but one that was searched for keeps its own row.
  const addNames = (block: NamesBlock, added: SheetName[]) => {
    const searched = new Set(blocks.value.flatMap(other => (other.kind === 'name' ? [other.label] : [])))
    const wanted = added.filter(({ label }) => !searched.has(label))
    const moved = new Set(wanted.map(({ label }) => label))
    for (const other of blocks.value) {
      if (other.kind !== 'name') other.names = other.names.filter(({ label }) => !moved.has(label))
    }
    block.names = [...block.names, ...wanted]
    // A heading without names is left behind when the same words are checked twice.
    blocks.value = blocks.value.filter(
      other => other.kind === 'name' || other.id === block.id || other.names.length > 0 || other.run,
    )
  }

  /** The flat and grouped views should present the same suggestions. */
  const suggestionState = (label: string): 'show' | 'wait' | 'hopeless' => {
    const tones = form.orderedEndings.value.map(tld => checks.getTone(label + tld)).filter(tone => tone !== 'skipped')
    if (tones.some(isFreeTone)) return 'show'
    if (tones.includes('pending')) return 'wait'
    return !tones.length || tones.some(tone => tone === 'unclear' || tone === 'error') ? 'show' : 'hopeless'
  }

  const hasFreeEnding = (label: string, endings: string[]): boolean =>
    endings.some(tld => isFreeTone(checks.getTone(`${label}${tld}`)))

  /** The few endings that many names are checked with first. */
  const firstEndings = (): string[] => {
    const chosen = form.orderedEndings.value
    if (chosen.length === 0) return DEFAULT_COMPARED_ENDINGS
    if (chosen.length <= MAX_COMPARED_ENDINGS) return chosen
    const usual = DEFAULT_COMPARED_ENDINGS.filter(tld => chosen.includes(tld))
    return usual.length === DEFAULT_COMPARED_ENDINGS.length ? usual : chosen.slice(0, MAX_COMPARED_ENDINGS)
  }

  const expand = (names: string[], endings: string[]) => names.flatMap(label => endings.map(tld => `${label}${tld}`))

  /**
   * Checks each name with a few endings, and then those with a free one with the
   * other columns too. Resolves after the first step; `rest` is the second.
   */
  const checkInSteps = async (
    names: string[],
    endings: string[],
    options: CheckOptions,
    selected = layout.value.columns,
  ) => {
    await checks.checkDomains(expand(names, endings), options)
    const promising = names.filter(label => hasFreeEnding(label, endings))
    return { rest: checks.checkDomains(expand(promising, selected), { signal: options.signal }) }
  }

  /** Checks names that the visitor listed: with every column at once, unless the list is long. */
  const checkListed = async (names: string[], options: CheckOptions) => {
    const endings = form.orderedEndings.value
    if (options.again === 'all' || names.length * endings.length <= MAX_DOMAINS_AT_ONCE) {
      return checks.checkDomains(expand(names, endings), options)
    }
    const { rest } = await checkInSteps(names, firstEndings(), options, endings)
    await rest
  }

  /**
   * Puts the ideas of an agent or the AI model on the sheet, and checks them in steps.
   */
  const compare = async (
    ideas: NameIdea[],
    endings: string[] = firstEndings(),
    { signal, block, group = () => '' }: CompareOptions = {},
  ): Promise<CompareOutcome> => {
    const outcome: CompareOutcome = { labels: [], endings: [], invalid: [], ignored: [] }

    for (const ending of endings) {
      const known = toKnownEnding(ending)
      if (!known) outcome.ignored.push(ending)
      else if (!outcome.endings.includes(known)) outcome.endings.push(known)
    }
    outcome.endings = outcome.endings.slice(0, MAX_COMPARED_ENDINGS).sort(compareTlds)
    if (outcome.endings.length === 0) return outcome

    const added: SheetName[] = []
    for (const { name, why = '' } of ideas.slice(0, MAX_COMPARED_NAMES)) {
      const { label } = parseDomainInput(name)
      const problem = label ? findNameProblem(label) : { message: 'The name is empty.' }
      if (problem) outcome.invalid.push({ name, reason: problem.message })
      else if (!outcome.labels.includes(label)) {
        outcome.labels.push(label)
        added.push({ label, why: why.trim(), group: group(label) })
      }
    }
    if (outcome.labels.length === 0 || signal?.aborted) return outcome

    // An ending needs a column to be seen.
    form.addComparedEndings(outcome.endings)
    addNames(block ?? comparedBlock(), added)
    const { rest } = await checkInSteps(outcome.labels, outcome.endings, { signal })
    rest.catch(() => {
      // Nobody waits for it. The row says which endings were not checked, and can check them.
    })
    return outcome
  }

  return {
    blocks,
    layout,
    labels,
    has,
    addSearched,
    addNames,
    addBlock,
    removeBlock,
    removeName,
    clear,
    restore,
    firstEndings,
    suggestionState,
    checkListed,
    compare,
  }
}

export type NameSheet = ReturnType<typeof useNameSheet>

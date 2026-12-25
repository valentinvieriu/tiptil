import { computed, reactive, ref } from 'vue'
import type { NameChecks } from '~/composables/useNameChecks'
import { findNameProblem, type SearchForm } from '~/composables/useSearchForm'
import { DEFAULT_COMPARED_ENDINGS, MAX_COMPARED_ENDINGS, MAX_COMPARED_NAMES } from '~/config/appConfig'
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
  const labels = computed(() =>
    blocks.value.flatMap(block => (block.kind === 'name' ? [block.label] : block.names.map(({ label }) => label))),
  )
  const has = (label: string): boolean => labels.value.includes(label)

  /** Gives a name a row of its own on top, unless it is on the sheet already. */
  const addName = (label: string) => {
    if (!has(label)) blocks.value = [{ id: ++lastId, kind: 'name', label }, ...blocks.value]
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
   * Puts these names on the sheet and checks each with a few endings. Names with
   * a free one then get the other columns too, without anybody waiting for it.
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
    form.addEndings(outcome.endings)
    addNames(block ?? comparedBlock(), added)
    await checks.checkDomains(expand(outcome.labels, outcome.endings), { signal })

    const promising = outcome.labels.filter(label => hasFreeEnding(label, outcome.endings))
    checks.checkDomains(expand(promising, layout.value.columns), { signal }).catch(() => {
      // The row says which endings were not checked, and can check them.
    })
    return outcome
  }

  return { blocks, layout, labels, has, addName, addBlock, removeBlock, firstEndings, compare }
}

export type NameSheet = ReturnType<typeof useNameSheet>

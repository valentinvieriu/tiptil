import type { DomainResult } from '~/composables/domain/types'
import type { SheetBlock } from '~/composables/useNameSheet'

/*
 * The sheet lasts as long as the tab: a reload, or a visit to a shop and back,
 * must not lose a list of names. sessionStorage never leaves this device, and
 * the browser empties it when the tab closes.
 */

export interface RememberedSheet {
  blocks: SheetBlock[]
  endings: string[]
  answers: DomainResult[]
}

// The number changes when an old sheet can no longer be read.
const KEY = 'tiptil:sheet:1'

const isBlock = (block: SheetBlock | null): block is SheetBlock =>
  typeof block?.id === 'number' &&
  (block.kind === 'name' ? typeof block.label === 'string' : Array.isArray(block.names))

export const readSheet = (): RememberedSheet | null => {
  try {
    const { blocks, endings, answers } = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as RememberedSheet
    if (!blocks.every(isBlock) || !Array.isArray(endings) || !Array.isArray(answers)) return null
    return { blocks, endings, answers }
  } catch {
    // Nothing stored, no storage, or something else wrote there.
    return null
  }
}

export const writeSheet = ({ blocks, endings, answers }: RememberedSheet) => {
  // A request to the AI model ends with the page, and one without a name yet leaves nothing to show.
  const finished = blocks
    .filter(block => block.kind === 'name' || block.names.length > 0)
    .map(block =>
      block.kind === 'name' || !block.run || block.run.phase === 'done'
        ? block
        : { ...block, run: { ...block.run, phase: 'done' as const, answer: '' } },
    )
  const store = (kept: DomainResult[]) =>
    sessionStorage.setItem(KEY, JSON.stringify({ blocks: finished, endings, answers: kept }))

  try {
    if (finished.length === 0) return sessionStorage.removeItem(KEY)
    try {
      store(answers)
    } catch {
      // Too large. The names matter most, and DNS can answer again.
      store([])
    }
  } catch {
    // No storage: this sheet lasts until the page closes.
  }
}

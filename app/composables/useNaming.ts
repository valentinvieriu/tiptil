import { computed, shallowRef } from 'vue'
import type { NameSheet, NamesBlock, NamingRun } from '~/composables/useNameSheet'
import { isDescription, joinWords } from '~/utils/domainInput'
import { getVariations } from '~/utils/nameVariations'

const FIRST_NAMES = 'first names'

const newRun = (asked: string): NamingRun => ({
  asked,
  phase: 'thinking',
  step: '',
  thoughts: '',
  answer: '',
  problem: '',
})

export const CLOSE_NAMES = 'Close to yours'
export const SAME_FEEL = 'Same feel'
export const OWN_WORDS = 'Your words, joined'

/** What one can ask for after the first names. The key is the heading and the button. */
export const MORE_NAMES = {
  'more names': 'Suggest other names, in another style than before.',
  shorter: 'Suggest shorter names: at most 6 letters, and easy to say.',
  'more playful': 'Suggest more playful names, with some humour or surprise.',
} as const

export type MoreNames = keyof typeof MORE_NAMES

const plain = (label: string) => label.replaceAll('-', '')

const describeProblem = (error: unknown): string => {
  const text = error instanceof Error ? error.message : String(error)
  return /failed to fetch|networkerror|load failed|cannot connect/i.test(text) ? 'Your Ollama does not answer.' : text
}

/** One request to the AI model: what to do, and where the names go. */
export interface NamingTask {
  block: NamesBlock
  group: (label: string) => string
  task: string
  signal: AbortSignal
}

/**
 * Name suggestions by the visitor's own AI model. One request gives one set of
 * names on the sheet; there is no conversation.
 */
export const useNaming = (sheet: NameSheet, askModel: (task: NamingTask) => Promise<void>) => {
  const active = shallowRef<{ block: NamesBlock; stopper: AbortController } | null>(null)
  // The block that the model works on.
  const running = computed(() => active.value?.block ?? null)
  const isBusy = computed(() => running.value !== null)

  const stop = () => active.value?.stopper.abort()

  const isRunning = (block: NamesBlock): boolean => running.value?.id === block.id

  /** Lets the model work on this block. Resolves when it is done, was stopped or failed. */
  const run = async (block: NamesBlock, asked: string, task: string, group: (label: string) => string) => {
    stop()
    const stopper = new AbortController()
    const { signal } = stopper
    active.value = { block, stopper }
    const before = { run: block.run, earlier: block.earlier ?? [], names: block.names.length }
    if (before.run?.thoughts.trim()) block.earlier = [...before.earlier, before.run]
    block.run = newRun(asked)
    // The visitor can ask for more names in this block while it still runs.
    const isReplaced = () => active.value?.block.id === block.id && active.value.stopper !== stopper

    try {
      await askModel({ block, group, task, signal })
    } catch (error) {
      if (!signal.aborted && block.run) block.run.problem = describeProblem(error)
    } finally {
      if (block.run && !isReplaced()) block.run.phase = 'done'
      if (active.value?.stopper === stopper) active.value = null
    }

    if (!signal.aborted || isReplaced()) return
    if (block.names.length === 0) sheet.removeBlock(block)
    // Half an answer promises names that never came, so the last whole one comes back.
    else if (before.run?.phase === 'done' && block.names.length === before.names) {
      block.run = before.run
      block.earlier = before.earlier
    } else if (block.run) block.run.answer = ''
  }

  /** Repeat the failed request, including the particular follow-up that failed. */
  const retry = (block: NamesBlock) => {
    const asked = block.run?.asked
    if (asked && Object.hasOwn(MORE_NAMES, asked)) return more(block, asked as MoreNames)
    if (block.like) return like(block, block.like)
    return first(block)
  }

  const first = (block: NamesBlock) => run(block, FIRST_NAMES, `The visitor typed: "${block.text}"`, () => '')

  /** Names for a text such as "a quiet backup tool for hobby developers". */
  const suggest = async (text: string) => {
    const known = sheet.blocks.value.find(
      (block): block is NamesBlock => block.kind === 'ideas' && !block.like && block.text === text,
    )
    if (known) return known.run?.problem ? retry(known) : more(known, 'more names')

    const block = sheet.addBlock({ kind: 'ideas', text, run: newRun(FIRST_NAMES) })
    // Only the names previewed before submission go to DNS automatically.
    if (!isDescription(text)) {
      const own = joinWords(text).map(name => ({ name }))
      void sheet.compare(own, undefined, { block, group: () => OWN_WORDS }).catch(() => {
        // The rows stay on the sheet as unchecked and can be opened to retry.
      })
    }
    await first(block)
  }

  /** Names close to one that is mostly taken, and names with the same feel. */
  const groupLike = (label: string) => (name: string) => (plain(name).includes(plain(label)) ? CLOSE_NAMES : SAME_FEEL)
  const suggestLike = async (label: string, free: string[]) => {
    const known = sheet.blocks.value.find(block => block.kind === 'ideas' && block.like === label)
    if (known) return more(known as NamesBlock, 'more names')

    const block = sheet.addBlock({ kind: 'ideas', text: label, like: label, run: newRun(FIRST_NAMES) })
    const variations = getVariations(label)
      .slice(0, 3)
      .map(name => ({ name }))
    void sheet.compare(variations, undefined, { block, group: groupLike(label) }).catch(() => {
      // Opening the unchecked rows can retry the lookup.
    })
    await like(block, label, free)
  }

  const like = async (block: NamesBlock, label: string, free: string[] = []) => {
    const still = free.length ? `Likely free endings include ${free.slice(0, 6).join(', ')}.` : ''
    await run(
      block,
      FIRST_NAMES,
      `The visitor wants the name "${label}", and wants alternatives. ${still} Suggest about 5 names that keep "${label}" or change it a little, and about 5 other names with the same feel.`,
      groupLike(label),
    )
  }

  /** Adds names to a block that has some. */
  const more = async (block: NamesBlock, what: MoreNames) => {
    const about = block.like ? `names like "${block.like}"` : `names for "${block.text}"`
    await run(block, what, `The visitor looks for ${about} and saw your first ones. ${MORE_NAMES[what]}`, () => what)
  }

  return { running, isBusy, isRunning, stop, retry, suggest, suggestLike, more }
}

export type Naming = ReturnType<typeof useNaming>

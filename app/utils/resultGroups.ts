import type { DomainResult } from '~/composables/domain/types'
import { TONE_LABELS, getResultTone, isFreeTone, type BoardTone, type ResultTone } from '~/utils/resultPresentation'

// What the visitor can do next: register it, find out more, or move on.
export type ResultGroupKey = 'free' | 'unclear' | 'taken'

const GROUP_BY_TONE: Record<ResultTone, ResultGroupKey> = {
  free: 'free',
  confirmed: 'free',
  unclear: 'unclear',
  error: 'unclear',
  expiring: 'taken',
  forsale: 'taken',
  parked: 'taken',
  taken: 'taken',
  reserved: 'taken',
}

export const getResultGroup = (result: DomainResult): ResultGroupKey => GROUP_BY_TONE[getResultTone(result)]

/** Sorts results into the page's lists, keeping the incoming order. */
export const groupResults = (results: DomainResult[]): Record<ResultGroupKey, DomainResult[]> => {
  const groups: Record<ResultGroupKey, DomainResult[]> = { free: [], unclear: [], taken: [] }
  results.forEach(result => groups[getResultGroup(result)].push(result))
  return groups
}

export interface Tally {
  free: number
  unsure: number
  waiting: number
  // Nobody asked about these yet.
  skipped: number
  total: number
}

export const countTones = (tones: BoardTone[]): Tally => ({
  free: tones.filter(isFreeTone).length,
  unsure: tones.filter(tone => tone === 'unclear' || tone === 'error').length,
  waiting: tones.filter(tone => tone === 'pending').length,
  skipped: tones.filter(tone => tone === 'skipped').length,
  total: tones.length,
})

/**
 * A row in two words. "none free" is a claim, so it needs an answer for every
 * ending: one that stayed silent can be free.
 */
export const describeTally = ({ free, unsure, waiting, skipped, total }: Tally): string => {
  const asked = total - skipped
  if (waiting > 0) return `${asked - waiting} of ${total}`
  if (asked === 0) return 'not checked'
  if (skipped > 0) return `${asked} of ${total} checked`
  if (free > 0) return `${free} free`
  return unsure > 0 ? `${unsure} unsure` : 'none free'
}

// Taken domains that can still come to the visitor.
const WORTH_NAMING: ResultTone[] = ['expiring', 'forsale', 'parked']

/** "8 free, 2 unsure, 9 taken (1 for sale)", for the details of a name and for screen readers. */
export const summarizeResults = (results: DomainResult[], unchecked = 0): string => {
  const { free, unclear, taken } = groupResults(results)
  const worth = WORTH_NAMING.flatMap(tone => {
    const count = taken.filter(result => getResultTone(result) === tone).length
    return count ? [`${count} ${TONE_LABELS[tone]}`] : []
  })
  return [
    free.length ? `${free.length} free` : unclear.length || unchecked || !taken.length ? '' : 'none free',
    unclear.length ? `${unclear.length} unsure` : '',
    taken.length ? `${taken.length} taken${worth.length ? ` (${worth.join(', ')})` : ''}` : '',
    unchecked ? `${unchecked} not checked` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

// What the visitor most likely wants to see first.
const PICK_ORDER: ResultTone[][] = [
  ['free', 'confirmed'],
  ['unclear', 'error'],
  ['expiring', 'forsale', 'parked'],
]

/** The result to show first when a name opens: a free one, or else the closest thing to it. */
export const pickBest = (results: DomainResult[]): DomainResult | undefined => {
  for (const tones of PICK_ORDER) {
    const found = results.find(result => tones.includes(getResultTone(result)))
    if (found) return found
  }
  return results[0]
}

const MIN_NAMES_ASKED = 3

/**
 * DNS services that stayed silent for at least half of the names they were
 * asked about. The second service is asked only about some names, so each one
 * is measured against its own share.
 */
export const getSilentProviders = (results: DomainResult[]): string[] => {
  const asked = new Map<string, number>()
  const silent = new Map<string, number>()
  const add = (counts: Map<string, number>, name: string) => counts.set(name, (counts.get(name) ?? 0) + 1)

  results.forEach(result => {
    const evidence = result.evidence ?? []
    new Set(evidence.map(item => item.provider)).forEach(name => {
      add(asked, name)
      if (evidence.every(item => item.provider !== name || item.outcome === 'no-answer')) add(silent, name)
    })
  })

  return Array.from(asked)
    .filter(([name, count]) => count >= MIN_NAMES_ASKED && (silent.get(name) ?? 0) / count >= 0.5)
    .map(([name]) => name)
}

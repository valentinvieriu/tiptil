import type { DomainResult, UnsureReason } from '~/composables/domain/types'
import { getResultTone, getUnsureCause, type ResultTone } from '~/utils/resultPresentation'

// The three lists on the page, by what the visitor can do next: register it,
// find out more, or move on.
export type ResultGroupKey = 'free' | 'unclear' | 'taken'
export type TakenTone = 'expiring' | 'forsale' | 'parked' | 'taken' | 'reserved'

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

// Splits unsure rows by why they are unsure, keeping the incoming order.
export const splitUnsureByCause = (results: DomainResult[]): Record<UnsureReason, DomainResult[]> => {
  const split: Record<UnsureReason, DomainResult[]> = { 'no-answer': [], 'cannot-tell': [] }
  results.forEach(result => split[getUnsureCause(result)].push(result))
  return split
}

// Names that can still come to you lead; the closed ones follow.
export const TAKEN_ORDER: TakenTone[] = ['expiring', 'forsale', 'parked', 'taken', 'reserved']

/** The taken rows as sub-lists in TAKEN_ORDER, without the empty ones. */
export const splitTaken = (results: DomainResult[]): Array<{ tone: TakenTone; results: DomainResult[] }> =>
  TAKEN_ORDER.map(tone => ({ tone, results: results.filter(result => getResultTone(result) === tone) })).filter(
    part => part.results.length > 0,
  )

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

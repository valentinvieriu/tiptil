import type { DomainResult } from '~/composables/domain/types'
import { getResultTone, getUnsureCause, type UnsureCause } from '~/utils/resultPresentation'

export type UnsureSplit = Record<UnsureCause, DomainResult[]>

// Splits unsure rows by why they are unsure, keeping the incoming order.
export const splitUnsureByCause = (results: DomainResult[]): UnsureSplit => {
  const split: UnsureSplit = { 'no-answer': [], 'cannot-tell': [], 'not-sold-here': [] }
  results.forEach(result => split[getUnsureCause(result)].push(result))
  return split
}

// Parked taken rows lead (they are often for sale); order is otherwise kept.
export const splitParkedFirst = (results: DomainResult[]) => {
  const parked: DomainResult[] = []
  const rest: DomainResult[] = []
  results.forEach(result => (getResultTone(result) === 'parked' ? parked : rest).push(result))
  return { parked, rest }
}

import { TLD_GROUPS, compareTlds, getTldGroupKey, type TldGroupKey } from './resultPresentation'

// More columns than this would be too narrow to read.
const MAX_COLUMNS = 20
// With more endings than that, the first ones keep a column: the popular group has 18.
const COLUMNS_BEFORE_FOLDS = 18

export interface ColumnFold {
  key: TldGroupKey
  label: string
  tlds: string[]
}

/** Which endings get a column of their own, and which share one column per group. */
export const splitColumns = (endings: string[]): { columns: string[]; folds: ColumnFold[] } => {
  const sorted = [...endings].sort(compareTlds)
  if (sorted.length <= MAX_COLUMNS) return { columns: sorted, folds: [] }

  const rest = sorted.slice(COLUMNS_BEFORE_FOLDS)
  return {
    columns: sorted.slice(0, COLUMNS_BEFORE_FOLDS),
    folds: TLD_GROUPS.map(({ key, label }) => ({
      key,
      label,
      tlds: rest.filter(tld => getTldGroupKey(tld) === key),
    })).filter(fold => fold.tlds.length > 0),
  }
}

/** Long endings are set smaller, so that each fits its column. */
export const getStampFontSize = (tld: string): string => {
  const { length } = tld
  if (length <= 4) return '16px'
  if (length <= 5) return '14.5px'
  if (length <= 6) return '13.5px'
  return length <= 8 ? '12px' : '10px'
}

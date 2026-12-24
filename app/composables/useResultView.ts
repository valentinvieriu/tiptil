import { computed, ref, type Ref } from 'vue'
import type { DomainResult } from '~/composables/domain/types'
import { TONE_LABELS, compareTlds, getDomainTld, getTldGroupKey, type TldGroupKey } from '~/utils/resultPresentation'
import { groupResults, splitTaken, splitUnsureByCause, type ResultGroupKey, type TakenTone } from '~/utils/resultGroups'

export type TldFilter = 'all' | TldGroupKey

const FILTERS: TldFilter[] = ['all', 'popular', 'country', 'modern']

const UNSURE_PARTS = [
  {
    cause: 'no-answer',
    title: 'no answer',
    note: 'A DNS service did not answer for these domains. Check them again. This is as private as the first check.',
  },
  {
    cause: 'cannot-tell',
    title: 'DNS cannot tell',
    note: 'The registry can tell you if these domains are free, if it offers a lookup. A registrar can also tell you. Each of them sees the domain when you ask.',
  },
] as const

const TAKEN_NOTES: Record<TakenTone, string> = {
  expiring: 'The registration of these domains ended, but nobody else can register them yet.',
  forsale: 'The owners say in DNS that these domains are for sale. tiptil did not check the price or the link.',
  parked: 'Parked domains are often for sale.',
  taken: '',
  reserved: 'Nobody registered these domains, but the registry does not sell them.',
}

const matchesFilter = (result: DomainResult, filter: TldFilter): boolean =>
  filter === 'all' || getTldGroupKey(getDomainTld(result.domain)) === filter

const countGroups = (groups: Record<ResultGroupKey, DomainResult[]>): Record<ResultGroupKey, number> => ({
  free: groups.free.length,
  unclear: groups.unclear.length,
  taken: groups.taken.length,
})

/** The results as the page lists them: filtered, sorted and grouped by what the visitor can do next. */
export const useResultView = (results: Ref<DomainResult[]>) => {
  const search = ref('')
  const filter = ref<TldFilter>('all')
  const isTakenOpen = ref(false)

  const isFiltered = computed(() => search.value.trim().length > 0 || filter.value !== 'all')

  const visible = computed(() => {
    const query = search.value.trim().toLowerCase()
    const endingQuery = query.startsWith('.') ? query : `.${query}`

    return results.value
      .filter(result => {
        const matchesSearch =
          !query || result.domain.toLowerCase().includes(query) || getDomainTld(result.domain).startsWith(endingQuery)
        return matchesSearch && matchesFilter(result, filter.value)
      })
      .sort((a, b) => compareTlds(getDomainTld(a.domain), getDomainTld(b.domain)))
  })

  const lists = computed(() => groupResults(visible.value))
  const counts = computed(() => countGroups(groupResults(results.value)))

  // The pinned tally counts the filtered rows while a filter is on.
  const tally = computed(() => {
    const source = isFiltered.value ? countGroups(lists.value) : counts.value
    return [
      { key: 'free' as const, label: 'free', count: source.free },
      { key: 'unclear' as const, label: 'unsure', count: source.unclear },
      { key: 'taken' as const, label: 'taken', count: source.taken },
    ].filter(item => item.key === 'free' || item.count > 0)
  })

  const unsureParts = computed(() => {
    const split = splitUnsureByCause(lists.value.unclear)
    return UNSURE_PARTS.map(part => ({ ...part, results: split[part.cause] })).filter(part => part.results.length > 0)
  })

  const takenParts = computed(() =>
    splitTaken(lists.value.taken).map(part => ({
      ...part,
      title: TONE_LABELS[part.tone],
      note: TAKEN_NOTES[part.tone],
    })),
  )

  // "1 expiring · 2 for sale", so names worth a look show before the list opens.
  const takenNote = computed(() =>
    takenParts.value
      .filter(part => part.tone !== 'taken')
      .map(part => `${part.results.length} ${part.title}`)
      .join(' · '),
  )

  const filterOptions = computed(() =>
    FILTERS.map(value => ({
      value,
      label: value,
      count: results.value.filter(result => matchesFilter(result, value)).length,
    })).filter(option => option.value === 'all' || option.count > 0 || filter.value === option.value),
  )

  const clearFilters = () => {
    search.value = ''
    filter.value = 'all'
  }

  return {
    search,
    filter,
    isTakenOpen,
    isFiltered,
    visible,
    lists,
    counts,
    tally,
    unsureParts,
    takenParts,
    takenNote,
    filterOptions,
    clearFilters,
  }
}

export type ResultView = ReturnType<typeof useResultView>

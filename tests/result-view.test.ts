import { expect, test } from 'vite-plus/test'
import { ref } from 'vue'
import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { useResultView } from '~/composables/useResultView'

const makeResult = (domain: string, status: DomainAvailabilityStatus): DomainResult => ({
  domain,
  status,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
})

const makeView = () =>
  useResultView(
    ref([
      makeResult('lumen.shop', DomainAvailabilityStatus.AVAILABLE),
      makeResult('lumen.de', DomainAvailabilityStatus.AVAILABLE),
      makeResult('lumen.dk', DomainAvailabilityStatus.REGISTERED),
      makeResult('lumen.com', DomainAvailabilityStatus.REGISTERED),
      makeResult('lumen.ph', DomainAvailabilityStatus.INDETERMINATE),
    ]),
  )

const domains = (results: DomainResult[]) => results.map(result => result.domain)

test('results are listed in the order of the endings, by what to do next', () => {
  const { lists } = makeView()
  expect(domains(lists.value.free)).toEqual(['lumen.de', 'lumen.shop'])
  expect(domains(lists.value.unclear)).toEqual(['lumen.ph'])
  expect(domains(lists.value.taken)).toEqual(['lumen.com', 'lumen.dk'])
})

test('the text filter finds an ending by its first letters, and the tally follows', () => {
  const view = makeView()
  view.search.value = '.d'
  expect(domains(view.visible.value)).toEqual(['lumen.de', 'lumen.dk'])
  expect(view.tally.value).toEqual([
    { key: 'free', label: 'free', count: 1 },
    { key: 'taken', label: 'taken', count: 1 },
  ])
  // What the whole check found does not change with the filter.
  expect(view.counts.value).toEqual({ free: 2, unclear: 1, taken: 2 })
})

test('the group filter offers only groups with results', () => {
  const view = makeView()
  expect(view.filterOptions.value.map(({ value, count }) => [value, count])).toEqual([
    ['all', 5],
    ['popular', 1],
    ['country', 3],
    ['modern', 1],
  ])
  view.filter.value = 'modern'
  expect(domains(view.visible.value)).toEqual(['lumen.shop'])
  view.clearFilters()
  expect(view.isFiltered.value).toBe(false)
  expect(view.visible.value).toHaveLength(5)
})

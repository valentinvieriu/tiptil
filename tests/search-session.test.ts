import { beforeEach, expect, test, vi } from 'vite-plus/test'
import { checkInWorker } from '~/composables/domain/checkInWorker'
import { DomainAvailabilityStatus } from '~/composables/domain/types'
import { useSearchSession } from '~/composables/useSearchSession'
import { createWebMcpHost } from '~/composables/useWebMcp'
import { buildReport } from '~/utils/webmcp'
import { popularTLDs } from '~/utils/tlds'

// Keep browser storage, history and focus out of these session tests.
vi.mock('vue', async importOriginal => ({
  ...(await importOriginal<typeof import('vue')>()),
  onMounted: () => {},
  onUnmounted: () => {},
}))
vi.mock('~/utils/jumpTo', () => ({ jumpTo: vi.fn() }))
vi.mock('~/composables/domain/checkInWorker', () => ({ checkInWorker: vi.fn() }))

const worker = vi.mocked(checkInWorker)
beforeEach(() => {
  worker.mockReset().mockImplementation(async (domains, { onResult }) => {
    domains.forEach(domain =>
      onResult({
        domain,
        status: domain.endsWith('.dev') ? DomainAvailabilityStatus.AVAILABLE : DomainAvailabilityStatus.REGISTERED,
        error: false,
        confidenceReasons: [],
        isParkedByNs: false,
        link: '',
      }),
    )
  })
})

const setUp = (endings = ['.com', '.dev']) => {
  const page = useSearchSession()
  page.form.endings.value = endings
  const host = createWebMcpHost(page)
  const report = () => buildReport(host.snapshot())
  return { page, host, report }
}

test('the typed domain stays selected even if a different ending is free', async () => {
  const { page } = setUp()
  await page.run('https://www.mossquill.com/notes')
  page.settleSelection()
  expect(page.selected.value).toBe('mossquill.com')
  expect(page.done.value).toBe(2)
  await page.run('mossquill')
  page.settleSelection()
  expect(page.selected.value).toBe('mossquill.dev')
})

test('an additional ending changes the search, with a way to ask only about the gaps', async () => {
  const { page, report } = setUp(['.com'])
  await page.run('mossquill, loomnote')
  page.form.endings.value = ['.com', '.dev']
  expect(report()).toMatchObject({ state: 'partial', requested: 4, checked: 2, unchecked: 2 })
  expect(page.announcement.value).toContain('2 not checked')
  expect(page.announcement.value).not.toContain('none free')
  await page.finishSearch()
  expect(worker.mock.calls.at(-1)?.[0]).toEqual(['mossquill.dev', 'loomnote.dev'])
  expect(report()).toMatchObject({ state: 'done', requested: 4, checked: 4, unchecked: 0 })
})

test('a failed list can be retried even after one row gets its answers', async () => {
  const { page, report } = setUp()
  worker.mockRejectedValueOnce(new Error('Worker offline'))
  await page.run('mossquill, loomnote')
  expect(report()).toMatchObject({ state: 'error', requested: 4, checked: 0, unchecked: 4 })
  expect(page.announcement.value).toContain('Check failed')
  expect(page.announcement.value).not.toContain('none free')
  await page.toggleName('loomnote')
  expect(report()).toMatchObject({ state: 'partial', checked: 2, unchecked: 2 })
  await page.finishSearch()
  expect(report()).toMatchObject({ state: 'done', checked: 4 })
})

test('folded endings count on the first search and on an explicit refresh', async () => {
  const { page, report } = setUp([...popularTLDs, '.de', '.fr', '.uk'])
  await page.run('mossquill, loomnote')
  expect(report()).toMatchObject({ state: 'done', checked: 42, requested: 42 })
  await page.run()
  expect(worker.mock.calls[1]?.[0]).toHaveLength(42)
})

test('a large list reports its gaps and an explicit refresh covers every combination', async () => {
  const { page, report } = setUp(popularTLDs)
  // None of the first batch have a free ending.
  worker.mockImplementationOnce(async (domains, { onResult }) => {
    domains.forEach(domain =>
      onResult({
        domain,
        status: DomainAvailabilityStatus.REGISTERED,
        error: false,
        confidenceReasons: [],
        isParkedByNs: false,
        link: '',
      }),
    )
  })
  await page.run('aa, bb, cc, dd, ee, ff')
  expect(report()).toMatchObject({ state: 'partial', requested: 108, checked: 24, unchecked: 84 })
  await page.run()
  expect(report()).toMatchObject({ state: 'done', checked: 108 })
})

test('a stopped refresh keeps old answers out of the report and retries the gaps', async () => {
  const { page, report } = setUp()
  await page.run('mossquill, loomnote')
  worker.mockImplementationOnce(async (_domains, { signal }) => {
    await new Promise<void>(resolve => signal?.addEventListener('abort', () => resolve()))
  })
  const checking = page.run()
  expect(report()).toMatchObject({ state: 'checking', requested: 4, checked: 0, unchecked: 0 })
  page.stop()
  await checking
  expect(report()).toMatchObject({ state: 'cancelled', requested: 4, checked: 0, unchecked: 4 })
  expect(page.announcement.value).toContain('Check stopped')
  await page.finishSearch()
  expect(worker).toHaveBeenCalledTimes(3)
  expect(report()).toMatchObject({ state: 'done', checked: 4 })
})

test('a comparison can add a column without altering the current search', async () => {
  const { page, host, report } = setUp()
  await page.run('mossquill')
  const before = report()
  await host.compareNames([{ name: 'loomnote' }], ['.studio'])
  expect(page.sheet.layout.value.columns).toContain('.studio')
  expect(report()).toEqual(before)
  expect(page.form.searchEndings.value).toEqual(['.com', '.dev'])
  await page.run('loomnote')
  expect(report()).toMatchObject({ name: 'loomnote', requested: 3 })
})

test('removing a listed name updates the field and the next submission', async () => {
  const { page } = setUp()
  await page.run('loomnote, mossquill, notion')
  page.removeName('mossquill')
  expect(page.form.name.value).toEqual('loomnote, notion')
  await page.run()
  expect(page.sheet.labels.value).toEqual(['loomnote', 'notion'])
})

test('undo restores the input and selected domain, and opening a saved domain fills a blank field', async () => {
  const { page } = setUp()
  await page.run('loomnote.com')
  const undo = page.startOver()
  expect(page.form.name.value).toBe('')
  undo()
  expect(page.form.name.value).toBe('loomnote')
  expect(page.openName.value).toBe('loomnote')
  expect(page.selected.value).toBe('loomnote.com')
  page.startOver()
  await page.showSaved('mossquill.dev')
  expect(page.form.name.value).toBe('mossquill')
  expect(page.form.canSubmit.value).toBe(true)
})

test('a removal undo does not also restore a different row removed later', async () => {
  const { page } = setUp()
  await page.run('loomnote, mossquill, notion')
  const undoFirst = page.removeName('mossquill')
  const undoSecond = page.removeName('notion')
  undoFirst()
  expect(page.sheet.labels.value).toEqual(['loomnote', 'mossquill'])
  expect(page.form.name.value).toBe('loomnote, mossquill')
  expect(page.searched.value).toEqual(page.sheet.labels.value)
  undoSecond()
  expect(page.sheet.labels.value).toEqual(['loomnote', 'mossquill', 'notion'])
  expect(page.form.name.value).toBe('loomnote, mossquill, notion')
  expect(page.searched.value).toEqual(page.sheet.labels.value)
})

test('removal and undo respect drafts and a newer search', async () => {
  const { page } = setUp()
  await page.run('loomnote, mossquill')
  page.form.name.value = 'draft'
  const undo = page.removeName('loomnote')
  expect(page.form.name.value).toBe('draft')
  page.form.name.value = 'new draft'
  undo()
  expect(page.form.name.value).toBe('new draft')
  const restore = page.startOver()
  await page.run('notion')
  restore()
  expect(page.form.name.value).toBe('notion')
  expect(page.searched.value).toEqual(['notion'])
  expect(page.sheet.labels.value).toEqual(['notion', 'loomnote', 'mossquill'])
})

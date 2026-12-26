import { expect, test } from 'vite-plus/test'
import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { useNameChecks } from '~/composables/useNameChecks'
import { useNameSheet, type NamesBlock } from '~/composables/useNameSheet'
import { useNaming, type NamingTask } from '~/composables/useNaming'
import { useSearchForm } from '~/composables/useSearchForm'
import { splitAnswer } from '~/utils/answerParts'
import { popularTLDs, countryTLDs, customTLDs } from '~/utils/tlds'
import { splitColumns } from '~/utils/sheetColumns'

const { AVAILABLE, REGISTERED } = DomainAvailabilityStatus

const makeResult = (domain: string, status: DomainAvailabilityStatus): DomainResult => ({
  domain,
  status,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
})

const setUp = (free: string[] = [], endings = ['.io', '.dev']) => {
  const checked: string[][] = []
  const checks = useNameChecks({
    check: async (domains, { onResult }) => {
      checked.push(domains)
      domains.forEach(domain => onResult(makeResult(domain, free.includes(domain) ? AVAILABLE : REGISTERED)))
    },
  })
  const form = useSearchForm()
  form.endings.value = endings
  const sheet = useNameSheet({ checks, form })
  const namesOf = (index: number) => {
    const block = sheet.blocks.value[index]
    return block?.kind === 'name' ? [block.label] : block?.names.map(({ label }) => label)
  }
  return { sheet, checks, form, checked, namesOf }
}

test('names are checked together, and what cannot be checked is named', async () => {
  const { sheet, checks, checked, namesOf } = setUp(['mote.io'])
  const outcome = await sheet.compare(
    [{ name: 'Vault' }, { name: 'mote.com', why: ' small ' }, { name: 'mote' }, { name: 'a b' }],
    ['io', '.dev', 'nope'],
  )

  expect(checked[0]).toEqual(['vault.io', 'vault.dev', 'mote.io', 'mote.dev'])
  expect(outcome).toMatchObject({ labels: ['vault', 'mote'], endings: ['.io', '.dev'], ignored: ['nope'] })
  expect(outcome.invalid).toEqual([{ name: 'a b', reason: 'A name cannot contain spaces.' }])
  expect(namesOf(0)).toEqual(['vault', 'mote'])
  expect((sheet.blocks.value[0] as NamesBlock).names[1]).toMatchObject({ why: 'small' })
  expect(checks.getTone('mote.io')).toBe('free')
  expect(checks.getTone('vault.io')).toBe('taken')
})

test('one request is limited to 12 names and 6 endings', async () => {
  const { sheet, checked } = setUp([], ['.io'])
  const names = Array.from({ length: 30 }, (_, index) => ({ name: `name${index}` }))
  await sheet.compare(names, ['com', 'org', 'net', 'io', 'dev', 'app', 'ai', 'me'])
  expect(checked[0]).toHaveLength(12 * 6)
})

test('a name with a free ending is checked with the other columns too, a taken one is not', async () => {
  const { sheet, checked } = setUp(['mote.io'], ['.io', '.dev', '.de', '.fr'])
  await sheet.compare([{ name: 'mote' }, { name: 'vault' }], ['.io'])
  expect(checked).toEqual([
    ['mote.io', 'vault.io'],
    ['mote.dev', 'mote.de', 'mote.fr'],
  ])
})

test('an ending that a tool adds becomes a column', async () => {
  const { sheet, form } = setUp([], ['.io'])
  await sheet.compare([{ name: 'mote' }], ['.fr'])
  expect(form.orderedEndings.value).toEqual(['.io', '.fr'])
  expect(sheet.layout.value.columns).toEqual(['.io', '.fr'])
})

test('a name has only one row, and one that was searched for keeps its place', async () => {
  const { sheet, namesOf } = setUp()
  sheet.addSearched(['lumen'])
  sheet.addSearched(['lumen'])
  const first = sheet.addBlock({ kind: 'ideas', text: 'light' })
  await sheet.compare([{ name: 'lumen' }, { name: 'mote' }], undefined, { block: first })
  const second = sheet.addBlock({ kind: 'ideas', text: 'small' })
  await sheet.compare([{ name: 'mote' }], undefined, { block: second })

  expect(sheet.labels.value.sort()).toEqual(['lumen', 'mote'])
  expect(namesOf(0)).toEqual(['mote'])
  // The first ideas lost their only name, so their heading is gone too.
  expect(sheet.blocks.value).toHaveLength(2)
  expect(namesOf(1)).toEqual(['lumen'])
})

test('listed names stand in the order they were typed, above the older ones', async () => {
  const { sheet, checked } = setUp([], ['.io', '.dev'])
  sheet.addSearched(['lumen'])
  sheet.addSearched(['pebble', 'lumen', 'tide'])
  expect(sheet.labels.value).toEqual(['pebble', 'tide', 'lumen'])

  await sheet.checkListed(['pebble', 'tide'], {})
  expect(checked).toEqual([['pebble.io', 'pebble.dev', 'tide.io', 'tide.dev']])
})

test('a long list starts with a few endings, and only names with a free one get the rest', async () => {
  const names = Array.from({ length: 12 }, (_, index) => `name${index}`)
  const { sheet, checked } = setUp(['name3.com'], popularTLDs)
  sheet.addSearched(names)
  await sheet.checkListed(names, {})
  expect(checked).toHaveLength(2)
  expect(checked[0]).toHaveLength(12 * 4)
  expect(checked[1]).toHaveLength(popularTLDs.length - 4)
  expect(checked[1]!.every(domain => domain.startsWith('name3.'))).toBe(true)
})

test('a name leaves the sheet with the names like it, and comes back in its place', async () => {
  const { sheet } = setUp()
  sheet.addSearched(['lumen', 'tide'])
  const like = sheet.addBlock({ kind: 'ideas', text: 'lumen', like: 'lumen' })
  await sheet.compare([{ name: 'lumenly' }], undefined, { block: like })
  const words = sheet.addBlock({ kind: 'words', text: 'quiet mote' })
  await sheet.compare([{ name: 'quietmote' }], undefined, { block: words })
  const before = [...sheet.labels.value]

  const undo = sheet.removeName('lumen')
  expect(sheet.labels.value).toEqual(['quietmote', 'tide'])
  const undoWords = sheet.removeName('quietmote')
  expect(sheet.blocks.value).toHaveLength(1)
  undoWords()
  sheet.addSearched(['pebble', 'lumen'])
  undo()
  expect(sheet.labels.value).toEqual(['pebble', ...before])
})

test('undo keeps a grouped name that has since been searched for on its own exactly once', async () => {
  const { sheet } = setUp()
  await sheet.compare([{ name: 'lumen' }, { name: 'tide' }])
  const undo = sheet.removeName('lumen')
  sheet.addSearched(['lumen'])
  undo()
  expect(sheet.labels.value).toEqual(['lumen', 'tide'])
})

test('names like a removed one go with it, however deep', async () => {
  const { sheet } = setUp()
  sheet.addSearched(['lumen', 'tide'])
  const like = sheet.addBlock({ kind: 'ideas', text: 'lumen', like: 'lumen' })
  await sheet.compare([{ name: 'solenne' }], undefined, { block: like })
  const deeper = sheet.addBlock({ kind: 'ideas', text: 'solenne', like: 'solenne' })
  await sheet.compare([{ name: 'solara' }], undefined, { block: deeper })

  const undo = sheet.removeName('lumen')
  expect(sheet.labels.value).toEqual(['tide'])
  expect(sheet.blocks.value).toHaveLength(1)
  undo()
  expect([...sheet.labels.value].sort()).toEqual(['lumen', 'solara', 'solenne', 'tide'])
})

test('an empty sheet can be undone too', () => {
  const { sheet } = setUp()
  sheet.addSearched(['lumen', 'tide'])
  const undo = sheet.clear()
  expect(sheet.labels.value).toEqual([])
  undo()
  expect(sheet.labels.value).toEqual(['lumen', 'tide'])
})

test('many endings share columns, and none is lost', () => {
  expect(splitColumns(popularTLDs)).toEqual({ columns: popularTLDs, folds: [] })

  const all = [...popularTLDs, ...countryTLDs, ...customTLDs]
  const { columns, folds } = splitColumns(all)
  expect(columns).toEqual(popularTLDs)
  expect(folds.map(({ key, tlds }) => [key, tlds.length])).toEqual([
    ['country', 121],
    ['modern', 20],
  ])
  expect([...columns, ...folds.flatMap(({ tlds }) => tlds)].sort()).toEqual([...all].sort())
})

// --- The AI model ---

const setUpNaming = (
  free: string[],
  answer: (task: NamingTask, sheet: ReturnType<typeof setUp>['sheet']) => Promise<void>,
) => {
  const parts = setUp(free)
  const tasks: NamingTask[] = []
  const naming = useNaming(parts.sheet, async task => {
    tasks.push(task)
    await answer(task, parts.sheet)
  })
  const ideas = () => parts.sheet.blocks.value.find((block): block is NamesBlock => block.kind === 'ideas')
  return { ...parts, naming, tasks, ideas }
}

test('a description goes to the model, and its names join the sheet', async () => {
  const { naming, tasks, ideas } = setUpNaming(['dirloom.io'], async ({ block, signal, group }, sheet) => {
    await sheet.compare([{ name: 'dirloom' }], undefined, { block, signal, group })
  })
  const text = 'a quiet backup tool for hobby developers'
  await naming.suggest(text)

  expect(tasks[0]!.task).toContain(text)
  expect(ideas()).toMatchObject({ text, names: [{ label: 'dirloom' }], run: { phase: 'done', problem: '' } })
  expect(naming.isBusy.value).toBe(false)

  // The same text again asks for more, in the same place.
  await naming.suggest(text)
  expect(tasks).toHaveLength(2)
  expect(tasks[1]!.block.id).toBe(tasks[0]!.block.id)
})

test('two words are checked joined as well, before the model answers', async () => {
  const { naming, checked } = setUpNaming([], async () => {})
  await naming.suggest('quiet backup')
  expect(checked[0]).toEqual(['quietbackup.io', 'quietbackup.dev', 'quiet-backup.io', 'quiet-backup.dev'])
})

test('when Ollama fails, retry sends the description only to the model', async () => {
  const { naming, checked, tasks, ideas } = setUpNaming([], async () => {
    throw new TypeError('Failed to fetch')
  })
  await naming.suggest('a quiet backup tool for hobby developers')
  expect(ideas()?.run).toMatchObject({ phase: 'done', problem: 'Your Ollama does not answer.' })
  expect(ideas()?.names).toEqual([])
  expect(checked).toEqual([])
  await naming.retry(ideas()!)
  await naming.suggest('a quiet backup tool for hobby developers')
  expect(tasks).toHaveLength(3)
  expect(tasks.every(task => task.task === tasks[0]!.task)).toBe(true)
  expect(checked).toEqual([])
})

test('a request for three names is not itself a name to check with DNS', async () => {
  const { naming, checked } = setUpNaming([], async () => {})
  await naming.suggest('three short names')
  expect(checked).toEqual([])
})

test('a stop ends the run without a trace when there are no names yet', async () => {
  const { naming, ideas } = setUpNaming([], ({ signal }) => new Promise(resolve => (signal.onabort = () => resolve())))
  const running = naming.suggest('a quiet backup tool for hobby developers')
  expect(naming.isRunning(ideas()!)).toBe(true)
  naming.stop()
  await running
  expect(ideas()).toBeUndefined()
  expect(naming.isBusy.value).toBe(false)
})

test('a stopped request for more names brings back the last whole answer', async () => {
  let isFirst = true
  const { naming, ideas } = setUpNaming(['dirloom.io'], async ({ block, signal, group }, sheet) => {
    if (isFirst) {
      isFirst = false
      await sheet.compare([{ name: 'dirloom' }], undefined, { block, signal, group })
      block.run!.answer = 'My favourite is dirloom.'
      return
    }
    block.run!.answer = 'I will lean into'
    await new Promise<void>(resolve => (signal.onabort = () => resolve()))
  })
  await naming.suggest('a quiet backup tool for hobby developers')
  const more = naming.more(ideas()!, 'more playful')
  expect(ideas()!.run!.answer).toBe('I will lean into')
  naming.stop()
  await more
  expect(ideas()!.run).toMatchObject({ phase: 'done', answer: 'My favourite is dirloom.' })
})

test('what the model thought for each request stays readable', async () => {
  const { naming, ideas } = setUpNaming(['dirloom.io'], async ({ block, signal, group }, sheet) => {
    const round = (block.earlier?.length ?? 0) + 1
    block.run!.thoughts = `Thought ${round}`
    if (round === 3) await new Promise<void>(resolve => (signal.onabort = () => resolve()))
    else await sheet.compare([{ name: `dirloom${round}` }], undefined, { block, signal, group })
  })
  const kept = () => (ideas()!.earlier ?? []).map(({ asked, thoughts }) => [asked, thoughts])
  await naming.suggest('a quiet backup tool for hobby developers')
  await naming.more(ideas()!, 'shorter')
  expect(kept()).toEqual([['first names', 'Thought 1']])
  expect(ideas()!.run).toMatchObject({ asked: 'shorter', thoughts: 'Thought 2' })

  // A stopped request goes, and the one before it is the latest again.
  const more = naming.more(ideas()!, 'more playful')
  expect(kept()).toHaveLength(2)
  naming.stop()
  await more
  expect(kept()).toEqual([['first names', 'Thought 1']])
  expect(ideas()!.run!.thoughts).toBe('Thought 2')
})

test('a second request takes over from the first', async () => {
  const { naming, sheet } = setUpNaming([], ({ signal, block }) =>
    block.text === 'something calm for tired parents'
      ? new Promise(resolve => (signal.onabort = () => resolve()))
      : Promise.resolve(),
  )
  const first = naming.suggest('something calm for tired parents')
  const second = naming.suggest('a very loud shop for drums')
  await Promise.all([first, second])
  expect(sheet.blocks.value.map(block => block.kind !== 'name' && block.text)).toEqual(['a very loud shop for drums'])
})

test('names like a taken one stand under it, in two groups', async () => {
  const { naming, ideas, tasks } = setUpNaming([], async ({ block, group }, sheet) => {
    await sheet.compare([{ name: 'lumenly' }, { name: 'solenne' }], undefined, { block, group })
  })
  await naming.suggestLike('lumen', ['.blog'])
  expect(tasks[0]!.task).toContain('Likely free endings include .blog.')
  expect(ideas()?.like).toBe('lumen')
  const groupOf = Object.fromEntries(ideas()!.names.map(({ label, group }) => [label, group]))
  expect(groupOf).toMatchObject({ getlumen: 'Close to yours', lumenly: 'Close to yours', solenne: 'Same feel' })
})

test('names stand out in the answer of the model, and its markup does not show', () => {
  expect(splitAnswer('**lumenhq.dev** beats `lumen`, not lumens.', ['lumen', 'lumenhq'])).toEqual([
    { text: 'lumenhq.dev', isName: true },
    { text: ' beats ', isName: false },
    { text: 'lumen', isName: true },
    { text: ', not lumens.', isName: false },
  ])
  expect(splitAnswer('', ['lumen'])).toEqual([])
  expect(splitAnswer('Nothing yet.', [])).toEqual([{ text: 'Nothing yet.', isName: false }])
})

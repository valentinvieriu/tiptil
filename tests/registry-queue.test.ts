import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { createRegistryQueue, getServerHost, type AskOutcome, type RegistryQuestion } from '~/utils/registryQueue'

const SHARED = 'https://rdap.shared.example/rdap/'
const from = (baseUrl: string, ...domains: string[]): RegistryQuestion[] => domains.map(domain => ({ domain, baseUrl }))

// Lets every promise that can settle do so; no test waits for real time.
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

/** A queue whose answers and pauses end only when the test says so. */
const makeQueue = (maxParallel?: number) => {
  const asked: string[] = []
  const open = new Map<string, (outcome: AskOutcome) => void>()
  const pauses: Array<() => void> = []
  const queue = createRegistryQueue({
    maxParallel,
    ask: domain => {
      asked.push(domain)
      return new Promise(resolve => open.set(domain, resolve))
    },
    sleep: () => new Promise(resolve => pauses.push(resolve)),
  })

  return {
    run: queue.run,
    asked,
    answer: async (domain: string, outcome: AskOutcome = 'answered') => {
      open.get(domain)!(outcome)
      await settle()
    },
    endPauses: async () => {
      pauses.splice(0).forEach(end => end())
      await settle()
    },
  }
}

test('one server gets one question at a time, with a pause between two', async () => {
  const { run, asked, answer, endPauses } = makeQueue()
  const done = run(from(SHARED, 'a.io', 'a.me'))
  await settle()
  assert.deepEqual(asked, ['a.io'], 'the second waits for the first answer')

  await answer('a.io')
  assert.deepEqual(asked, ['a.io'], 'and then for the pause')

  await endPauses()
  assert.deepEqual(asked, ['a.io', 'a.me'])

  await answer('a.me')
  assert.deepEqual(await done, { stopped: [], notAsked: [] }, 'the run does not wait for the last pause')
})

test('servers are told apart by host, not by address or ending', async () => {
  assert.equal(getServerHost('https://rdap.shared.example/one/'), 'rdap.shared.example')
  assert.equal(getServerHost('not an address'), '')

  const { run, asked } = makeQueue()
  void run([
    { domain: 'a.io', baseUrl: 'https://rdap.shared.example/one/' },
    { domain: 'a.me', baseUrl: 'https://rdap.shared.example/two/' },
    { domain: 'a.de', baseUrl: 'https://rdap.other.example/' },
  ])
  await settle()
  assert.deepEqual(asked, ['a.io', 'a.de'])
})

test('different servers are asked side by side, up to the limit', async () => {
  const { run, asked, answer } = makeQueue(2)
  void run(['a.de', 'a.fr', 'a.nl'].flatMap(domain => from(`https://${domain}/`, domain)))
  await settle()
  assert.deepEqual(asked, ['a.de', 'a.fr'])

  await answer('a.fr')
  assert.deepEqual(asked, ['a.de', 'a.fr', 'a.nl'], 'a pause on one server does not hold up another')
})

test('after the first failure a server is left alone, and the others go on', async () => {
  const { run, asked, answer, endPauses } = makeQueue()
  const done = run([
    ...from(SHARED, 'a.io', 'a.me', 'a.ai', 'a.info'),
    ...from('https://rdap.other.example/', 'a.de', 'a.fr'),
  ])
  await settle()
  await answer('a.io')
  await answer('a.de')
  await endPauses()
  await answer('a.me', 'failed')
  await answer('a.fr')
  await endPauses()

  assert.deepEqual(asked, ['a.io', 'a.de', 'a.me', 'a.fr'])
  assert.deepEqual(await done, { stopped: ['rdap.shared.example'], notAsked: ['a.ai', 'a.info'] })
})

test('a failure on the last name leaves nothing out, so nothing was stopped', async () => {
  const { run, answer } = makeQueue()
  const done = run(from(SHARED, 'a.io'))
  await settle()
  await answer('a.io', 'failed')
  assert.deepEqual(await done, { stopped: [], notAsked: [] })
})

test('an ask that throws counts as a failure', async () => {
  const queue = createRegistryQueue({
    ask: async () => {
      throw new Error('broken')
    },
    sleep: async () => {},
  })
  assert.deepEqual((await queue.run(from(SHARED, 'a.io', 'a.me'))).notAsked, ['a.me'])
})

test('a new run may ask a server again that failed before', async () => {
  const { run, asked, answer, endPauses } = makeQueue()
  const first = run(from(SHARED, 'a.io', 'a.me'))
  await settle()
  await answer('a.io', 'failed')
  await first

  const second = run(from(SHARED, 'a.io', 'a.me'))
  await settle()
  assert.deepEqual(asked, ['a.io'], 'but the pause still holds')
  await endPauses()
  await answer('a.io')
  await endPauses()
  await answer('a.me')
  assert.deepEqual(await second, { stopped: [], notAsked: [] })
})

test('a single question waits for its turn in a running batch, and its failure stops the batch', async () => {
  const { run, asked, answer, endPauses } = makeQueue()
  const batch = run(from(SHARED, 'a.io', 'a.me', 'a.ai'))
  await settle()
  const single = run(from(SHARED, 'a.live'))
  await settle()
  assert.deepEqual(asked, ['a.io'])

  await answer('a.io')
  await endPauses()
  assert.deepEqual(asked, ['a.io', 'a.live'], 'it goes before the rest of the batch')

  await answer('a.live', 'failed')
  await endPauses()
  assert.deepEqual(asked, ['a.io', 'a.live'])
  assert.deepEqual((await batch).notAsked, ['a.me', 'a.ai'])
  assert.deepEqual(await single, { stopped: [], notAsked: [] })
})

test('a name that needs no answer any more costs no pause', async () => {
  const { run, asked, answer } = makeQueue()
  void run(from(SHARED, 'a.io', 'a.me'))
  await settle()
  await answer('a.io', 'skipped')
  assert.deepEqual(asked, ['a.io', 'a.me'])
})

test('an aborted run sends nothing more', async () => {
  const { run, asked, answer, endPauses } = makeQueue()
  const end = new AbortController()
  const done = run(from(SHARED, 'a.io', 'a.me'), end.signal)
  await settle()
  await answer('a.io')
  end.abort()
  await endPauses()
  assert.deepEqual(asked, ['a.io'])
  assert.deepEqual(await done, { stopped: [], notAsked: [] })
})

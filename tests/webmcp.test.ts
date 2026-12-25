import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { RESULT_TONES, TONE_LABELS } from '~/utils/resultPresentation'
import {
  buildReport,
  buildToolRequest,
  createTools,
  registerWebMcpTools,
  type CheckState,
  type PageSnapshot,
  type WebMcpHost,
} from '~/utils/webmcp'

const makeResult = (overrides: Partial<DomainResult> = {}): DomainResult => ({
  domain: 'lumen.io',
  status: DomainAvailabilityStatus.AVAILABLE,
  error: false,
  link: 'https://www.namecheap.com/domains/registration/results/?domain=lumen.io',
  confidenceReasons: [],
  isParkedByNs: false,
  ...overrides,
})

const snapshot = (overrides: Partial<PageSnapshot> = {}): PageSnapshot => ({
  state: 'done',
  label: 'lumen',
  tlds: ['.io', '.com', '.ph'],
  results: [
    makeResult({ domain: 'lumen.com', status: DomainAvailabilityStatus.REGISTERED, link: 'https://lumen.com' }),
    makeResult(),
    makeResult({ domain: 'lumen.ph', status: DomainAvailabilityStatus.INDETERMINATE, unsureReason: 'cannot-tell' }),
  ],
  compared: [],
  ignored: [],
  notAsked: [],
  rdapSupport: () => 'supported',
  ...overrides,
})

const fakeHost = (overrides: Partial<WebMcpHost> = {}) => {
  const calls: string[] = []
  let state: CheckState = 'done'
  const host: WebMcpHost = {
    snapshot: () => snapshot({ state }),
    applyRequest: async request => {
      calls.push(`apply:${request.name}`)
    },
    requestVerify: domains => {
      calls.push(`verify:${domains.join(',')}`)
      state = 'awaiting-consent'
      return { status: 'awaiting-consent', domains }
    },
    registrySupportReady: async () => {},
    verifiable: async () => ({ searched: ['lumen.io'], compared: [] }),
    waitWhile: async () => {
      if (state === 'awaiting-consent') state = 'done'
      return state
    },
    wasRegistryRefused: () => true,
    compareNames: async () => ({ labels: [], endings: [], invalid: [], ignored: [] }),
    comparedEndings: () => ['.com', '.io'],
    saveDomains: domains => domains,
    ...overrides,
  }
  return { host, calls }
}

const parse = <T>(result: T) => result as Record<string, any>

test('tool input becomes the same request a link makes', () => {
  const request = buildToolRequest({ name: 'Lumen', tlds: ['com', '.io', 'notreal'], groups: ['modern'] })
  assert.equal(request.name, 'Lumen')
  assert.ok(request.tlds!.includes('.com') && request.tlds!.includes('.io'))
  assert.ok(request.tlds!.includes('.shop'), 'groups expand to their endings')
  assert.deepEqual(request.ignored, ['.notreal'])
  assert.equal(request.run, true)
  assert.equal(request.verify, false, 'registry lookups have their own tool')

  assert.deepEqual(buildToolRequest({ name: 'lumen.ai' }).tlds, ['.ai'])
  assert.equal(buildToolRequest({ name: 'lumen' }).tlds, undefined)
})

test('the report lists free names first and explains unsure ones', () => {
  const report = buildReport(snapshot())
  assert.deepEqual(
    report.results!.map(result => result.domain),
    ['lumen.io', 'lumen.ph', 'lumen.com'],
  )
  assert.deepEqual(report.counts, { taken: 1, free: 1, unclear: 1 })

  const [free, unsure] = report.results!
  assert.equal(free!.status, 'free')
  assert.deepEqual(free!.registry, { lookup: 'supported' })
  assert.equal(free!.next_step!.label, 'register')
  assert.equal(unsure!.unsure_cause, 'cannot-tell')
  assert.deepEqual(unsure!.registry, { lookup: 'supported' }, 'unsure names can be asked too')
  assert.ok(report.statuses!.free && !('reserved' in report.statuses!), 'only statuses present are explained')
  assert.match(report.caveat!, /does not prove it/)
})

test('expiring, for-sale and reserved names carry their details, in a fixed order', () => {
  const { REGISTERED, RESERVED } = DomainAvailabilityStatus
  const report = buildReport(
    snapshot({
      results: [
        makeResult({
          domain: 'lumen.dev',
          status: RESERVED,
          rdapVerification: { status: 'not_found', checkedAt: '', reservedNote: 'Reserved name' },
        }),
        makeResult({ domain: 'lumen.com', status: REGISTERED }),
        makeResult({
          domain: 'lumen.net',
          status: REGISTERED,
          forSale: { price: 'EUR 900', text: 'Mail me', url: 'javascript:alert(1)' },
        }),
        makeResult({
          domain: 'lumen.app',
          status: REGISTERED,
          rdapVerification: {
            status: 'found',
            checkedAt: '',
            phase: 'redemption',
            expiresAt: '2026-12-03T10:00:00Z',
          },
        }),
        makeResult(),
      ],
    }),
  )
  assert.deepEqual(
    report.results!.map(result => result.status),
    ['free', 'expiring', 'forsale', 'taken', 'reserved'],
  )
  const [, expiring, forSale, , reserved] = report.results!
  assert.deepEqual(expiring!.registry, {
    lookup: 'supported',
    answer: 'found',
    phase: 'redemption',
    expiry_date: '2026-12-03',
  })
  assert.equal(forSale!.for_sale!.price, 'EUR 900')
  assert.equal(forSale!.for_sale!.url, undefined, 'an unsafe link is left out')
  assert.ok(!forSale!.reason.includes('900'), "the owner's words stay out of the reason")
  assert.equal(reserved!.registry!.note, 'Reserved name')
})

test('results can hold text by strangers, so the tools say so', () => {
  createTools(fakeHost().host).forEach(tool => assert.equal(tool.annotations?.untrustedContentHint, true, tool.name))
})

test('the agent guide documents every status and none that is gone', () => {
  const guide = readFileSync(new URL('../public/llms.txt', import.meta.url), 'utf8')
  RESULT_TONES.forEach(tone => assert.ok(guide.includes(`| \`${tone}\` | ${TONE_LABELS[tone]} |`), tone))
  assert.doesNotMatch(guide, /`premium`|not-sold-here|sold_as/)
})

test('the report can be narrowed by status without changing the counts', () => {
  const report = buildReport(snapshot(), { statuses: ['free'] })
  assert.deepEqual(
    report.results!.map(result => result.domain),
    ['lumen.io'],
  )
  assert.equal(report.checked, 3)
})

test('an invalid request says why', () => {
  const report = buildReport(snapshot({ state: 'invalid', invalidReason: 'Use at least 2 characters.' }))
  assert.match(report.note, /Use at least 2 characters\.$/)
  assert.equal('results' in report, false, 'results on the page belong to the previous search')
})

test('check_domains starts the search through the page and waits for it', async () => {
  const { host, calls } = fakeHost()
  const tool = createTools(host).find(candidate => candidate.name === 'check_domains')!
  const result = await tool.execute({ name: 'lumen', groups: ['popular'] })
  assert.deepEqual(calls, ['apply:lumen'])
  assert.equal(parse(result).state, 'done')
  assert.equal(result.ok, true)

  const missing = await tool.execute({})
  assert.equal(missing.ok, false)
})

test('verify_with_registry waits for consent and reports a refusal', async () => {
  const { host, calls } = fakeHost()
  const tool = createTools(host).find(candidate => candidate.name === 'verify_with_registry')!
  let interaction = false
  const result = await tool.execute(
    { domains: ['lumen.io', 'lumen.com'] },
    {
      requestUserInteraction: async callback => {
        interaction = true
        return callback()
      },
    },
  )
  assert.deepEqual(calls, ['verify:lumen.io'], 'only askable names go to the page')
  assert.ok(interaction, 'the browser is told the visitor must act')
  assert.equal(result.ok, false)
  assert.match(parse(result).note, /did not agree/)
})

test('verify_with_registry reports consent given and names not asked', async () => {
  let state: CheckState = 'done'
  const { host } = fakeHost({
    requestVerify: domains => {
      state = 'verifying'
      return { status: 'started', domains }
    },
    waitWhile: async () => (state = 'done'),
    snapshot: () => snapshot({ state }),
    wasRegistryRefused: () => false,
  })
  const tool = createTools(host).find(candidate => candidate.name === 'verify_with_registry')!
  const report = parse(await tool.execute({ domains: ['lumen.io', 'lumen.com'] }))
  assert.equal(report.state, 'done')
  assert.deepEqual(
    report.results.map((result: { domain: string }) => result.domain),
    ['lumen.io'],
  )
  assert.deepEqual(report.not_asked, ['lumen.com'])
})

test('a stopped batch is reported, with the names that were not asked', async () => {
  const { host } = fakeHost({ snapshot: () => snapshot({ notAsked: ['lumen.io'] }) })
  for (const name of ['get_results', 'verify_with_registry']) {
    const tool = createTools({ ...host, requestVerify: domains => ({ status: 'started', domains }) }).find(
      candidate => candidate.name === name,
    )!
    const report = parse(await tool.execute({}))
    assert.deepEqual(report.registry_stopped.not_asked, ['lumen.io'])
    assert.match(report.registry_stopped.note, /Do not ask again at once/)
    const row = report.results.find((result: { domain: string }) => result.domain === 'lumen.io')
    assert.equal(row.status, 'free', 'it keeps its DNS status')
    assert.equal(row.registry.answer, undefined, 'and is not marked as failed')
  }
  assert.equal(buildReport(snapshot()).registry_stopped, undefined)
})

test('verify_with_registry needs a finished check', async () => {
  const { host, calls } = fakeHost({ snapshot: () => snapshot({ state: 'checking' }) })
  const tool = createTools(host).find(candidate => candidate.name === 'verify_with_registry')!
  const result = await tool.execute({})
  assert.equal(result.ok, false)
  assert.deepEqual(calls, [])
})

test('tools register with registerTool and are removed on cleanup', () => {
  const registered = new Set<string>()
  const removed: string[] = []
  const modelContext = {
    registerTool: (tool: { name: string }, options?: { signal?: AbortSignal }) => {
      registered.add(tool.name)
      options?.signal?.addEventListener('abort', () => removed.push(tool.name))
    },
    unregisterTool: (name: string) => registered.delete(name),
  }
  const cleanup = registerWebMcpTools(fakeHost().host, { document: { modelContext } })
  assert.deepEqual([...registered].sort(), [
    'check_domains',
    'compare_names',
    'get_results',
    'save_domains',
    'verify_with_registry',
  ])
  cleanup()
  assert.equal(registered.size, 0)
  assert.equal(removed.length, 5)
})

test('document.modelContext, as Chrome has it, wins over navigator', () => {
  const used: string[] = []
  registerWebMcpTools(fakeHost().host, {
    document: {
      modelContext: {
        registerTool: async () => {
          used.push('document')
        },
      },
    },
    navigator: {
      modelContext: {
        registerTool: async () => {
          used.push('navigator')
        },
      },
    },
  })
  assert.deepEqual([...new Set(used)], ['document'])
})

test('tools register with provideContext where that is the API', () => {
  let tools: Array<{ name: string }> = []
  let cleared = false
  const cleanup = registerWebMcpTools(fakeHost().host, {
    navigator: {
      modelContext: {
        provideContext: (context: { tools: Array<{ name: string }> }) => {
          tools = context.tools
        },
        clearContext: () => {
          cleared = true
        },
      },
    },
  })
  assert.equal(tools.length, 5)
  cleanup()
  assert.ok(cleared)
})

test('without WebMCP nothing happens', () => {
  assert.doesNotThrow(() => registerWebMcpTools(fakeHost().host, {})())
  assert.doesNotThrow(() => registerWebMcpTools(fakeHost().host, undefined)())
})

test('one failing tool does not stop the others, and the status says so', () => {
  const registered: string[] = []
  const statuses: string[] = []
  const warn = console.warn
  console.warn = () => {}
  try {
    registerWebMcpTools(
      fakeHost().host,
      {
        document: {
          modelContext: {
            registerTool: (tool: { name: string }) => {
              if (tool.name === 'get_results') throw new TypeError('bad schema')
              registered.push(tool.name)
            },
          },
        },
      },
      status => statuses.push(status),
    )
  } finally {
    console.warn = warn
  }
  assert.deepEqual(registered, ['compare_names', 'check_domains', 'verify_with_registry', 'save_domains'])
  assert.deepEqual(statuses, ['partial'])
})

test('an async registerTool that rejects is caught and reported', async () => {
  const statuses: string[] = []
  const warn = console.warn
  console.warn = () => {}
  try {
    registerWebMcpTools(
      fakeHost().host,
      {
        document: {
          modelContext: {
            registerTool: async () => {
              throw new Error('denied')
            },
          },
        },
      },
      status => statuses.push(status),
    )
    await new Promise(resolve => setTimeout(resolve, 0))
  } finally {
    console.warn = warn
  }
  assert.deepEqual(statuses, ['failed'])
})

test('the status reports a browser without WebMCP', () => {
  const statuses: string[] = []
  registerWebMcpTools(fakeHost().host, {}, status => statuses.push(status))
  assert.deepEqual(statuses, ['unsupported'])
})

const toolOf = (host: WebMcpHost, name: string) => createTools(host).find(tool => tool.name === name)!

test('compare_names reads names in any form and groups their endings', async () => {
  const asked: unknown[] = []
  const { host } = fakeHost({
    snapshot: () =>
      snapshot({
        compared: [
          makeResult({ domain: 'mote.com', status: DomainAvailabilityStatus.REGISTERED }),
          makeResult({ domain: 'mote.io' }),
          makeResult({ domain: 'hush.com', status: DomainAvailabilityStatus.REGISTERED, isParkedByNs: true }),
          makeResult({ domain: 'hush.io', status: DomainAvailabilityStatus.INDETERMINATE }),
        ],
      }),
    compareNames: async (names, endings) => {
      asked.push(names, endings)
      return { labels: ['mote', 'hush'], endings: ['.com', '.io'], invalid: [], ignored: [] }
    },
  })

  const reply = parse(
    await toolOf(host, 'compare_names').execute({ names: ['mote', { name: 'hush', why: 'quiet' }, 7] }),
  )
  assert.deepEqual(asked, [
    [
      { name: 'mote', why: undefined },
      { name: 'hush', why: 'quiet' },
    ],
    ['.com', '.io'],
  ])
  assert.deepEqual(reply.names, [
    { name: 'mote', taken: ['.com'], free: ['.io'] },
    { name: 'hush', for_sale_or_parked: ['.com'], unsure: ['.io'] },
  ])
  assert.equal(reply.ok, true)
  assert.equal(parse(await toolOf(host, 'compare_names').execute({ names: [] })).ok, false)
})

test('compared names can be verified before any search, but only when they are listed', async () => {
  const { host, calls } = fakeHost({
    snapshot: () => snapshot({ state: 'idle', results: [], compared: [makeResult({ domain: 'mote.io' })] }),
    verifiable: async () => ({ searched: [], compared: ['mote.io'] }),
    requestVerify: domains => {
      calls.push(`verify:${domains.join(',')}`)
      return { status: 'started', domains }
    },
  })
  const verify = toolOf(host, 'verify_with_registry')

  assert.equal(parse(await verify.execute({})).ok, false)
  assert.deepEqual(calls, [])
  const reply = parse(await verify.execute({ domains: ['mote.io'] }))
  assert.deepEqual(calls, ['verify:mote.io'])
  assert.deepEqual(
    reply.results.map((result: { domain: string }) => result.domain),
    ['mote.io'],
  )
})

test('save_domains says which domains the page does not know', async () => {
  const { host } = fakeHost({ saveDomains: domains => domains.filter(domain => domain === 'mote.io') })
  const reply = parse(await toolOf(host, 'save_domains').execute({ domains: ['Mote.io', 'other.io'] }))
  assert.deepEqual(reply.saved, ['mote.io'])
  assert.deepEqual(reply.not_saved, ['other.io'])
})

import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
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
  isParkedByTxt: false,
  providerStatuses: [
    { name: 'Google', ok: true },
    { name: 'Cloudflare', ok: true },
  ],
  ...overrides,
})

const snapshot = (overrides: Partial<PageSnapshot> = {}): PageSnapshot => ({
  state: 'done',
  label: 'lumen',
  tlds: ['.io', '.com', '.br'],
  results: [
    makeResult({ domain: 'lumen.com', status: DomainAvailabilityStatus.REGISTERED, link: 'https://lumen.com' }),
    makeResult(),
    makeResult({ domain: 'lumen.br', status: DomainAvailabilityStatus.INDETERMINATE }),
  ],
  ignored: [],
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
    verifiable: async () => ['lumen.io'],
    waitWhile: async () => {
      if (state === 'awaiting-consent') state = 'done'
      return state
    },
    hasRegistryConsent: () => false,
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
    ['lumen.io', 'lumen.br', 'lumen.com'],
  )
  assert.deepEqual(report.counts, { taken: 1, free: 1, unclear: 1 })

  const [free, unsure] = report.results!
  assert.equal(free!.status, 'free')
  assert.deepEqual(free!.registry, { lookup: 'supported' })
  assert.equal(free!.next_step!.label, 'register')
  assert.equal(unsure!.unsure_cause, 'not-sold-here')
  assert.equal(unsure!.sold_as, 'lumen.com.br')
  assert.ok(report.statuses!.free && !('premium' in report.statuses!), 'only statuses present are explained')
  assert.match(report.caveat!, /does not prove it/)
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
  assert.deepEqual(calls, ['verify:lumen.io'], 'only free, askable names go to the page')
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
    hasRegistryConsent: () => true,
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
  assert.deepEqual([...registered].sort(), ['check_domains', 'get_results', 'verify_with_registry'])
  cleanup()
  assert.equal(registered.size, 0)
  assert.equal(removed.length, 3)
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
  assert.equal(tools.length, 3)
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
  assert.deepEqual(registered, ['check_domains', 'verify_with_registry'])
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

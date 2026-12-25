import { afterEach, expect, test, vi } from 'vite-plus/test'
import { connectToOllama, isThisComputer, readOllamaUrl, suggestModel } from '~/utils/ollama'

afterEach(() => vi.unstubAllGlobals())

const stubFetch = (answer: (url: string, init?: RequestInit) => Response) => {
  const urls: string[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    urls.push(url)
    return answer(url, init)
  })
  return urls
}
const stubPermission = (state: string) =>
  vi.stubGlobal('navigator', { permissions: { query: async () => ({ state }) } })
const fail = () => {
  throw new TypeError('Failed to fetch')
}

test('an address is read with or without its scheme and path', () => {
  expect(readOllamaUrl(' localhost:11434 ')).toBe('http://localhost:11434')
  expect(readOllamaUrl('http://127.0.0.1:11434/api/')).toBe('http://127.0.0.1:11434')
  expect(readOllamaUrl('https://ollama.example/v1')).toBe('https://ollama.example')
  expect(readOllamaUrl('')).toBe('')
  expect(readOllamaUrl('not an address')).toBe('')
})

test('only loopback addresses count as this computer', () => {
  expect(isThisComputer('http://localhost:11434')).toBe(true)
  expect(isThisComputer('http://127.0.0.1:11434')).toBe(true)
  expect(isThisComputer('http://[::1]:11434')).toBe(true)
  expect(isThisComputer('http://192.168.1.20:11434')).toBe(false)
  expect(isThisComputer('http://localhost.example.com')).toBe(false)
})

test('only models that run here and can use tools are offered', async () => {
  stubFetch(() =>
    Response.json({
      models: [
        { name: 'think:30b', size: 30, capabilities: ['completion', 'tools', 'thinking'] },
        { name: 'plain:70b', size: 70, capabilities: ['completion', 'tools'] },
        { name: 'embed', size: 1, capabilities: ['embedding'] },
        { name: 'big:cloud', size: 0, remote_host: 'https://ollama.com', capabilities: ['completion', 'tools'] },
      ],
    }),
  )
  const connection = await connectToOllama('localhost:11434')
  if (!connection.ok) throw new Error(connection.problem)
  expect(connection.models.map(model => model.name)).toEqual(['plain:70b', 'think:30b'])
  expect(connection).toMatchObject({ inCloud: 1, withoutTools: 1 })
  expect(suggestModel(connection.models)?.name).toBe('think:30b')
  expect(suggestModel([])).toBeUndefined()
})

test('an older Ollama is asked what each model can do', async () => {
  const urls = stubFetch(url =>
    url.endsWith('/api/show')
      ? Response.json({ capabilities: ['completion', 'tools'] })
      : Response.json({ models: [{ name: 'old:7b', size: 7 }] }),
  )
  const connection = await connectToOllama('localhost:11434')
  expect(connection).toMatchObject({ ok: true, models: [{ name: 'old:7b', thinks: false }] })
  expect(urls).toEqual(['http://localhost:11434/api/tags', 'http://localhost:11434/api/show'])
})

test('each way to fail has its own name, since each has its own fix', async () => {
  stubPermission('prompt')
  // Ollama answers, but the browser hides the answer from this page.
  stubFetch((_url, init) => (init?.mode === 'no-cors' ? new Response() : fail()))
  expect(await connectToOllama('localhost:11434')).toEqual({ ok: false, problem: 'refused' })

  stubFetch(fail)
  expect(await connectToOllama('localhost:11434')).toEqual({ ok: false, problem: 'not-running' })
  stubPermission('denied')
  expect(await connectToOllama('localhost:11434')).toEqual({ ok: false, problem: 'blocked' })

  stubFetch(() => new Response('<html>', { status: 200 }))
  expect(await connectToOllama('localhost:3000')).toEqual({ ok: false, problem: 'not-ollama' })
  expect(await connectToOllama('')).toEqual({ ok: false, problem: 'bad-address' })
})

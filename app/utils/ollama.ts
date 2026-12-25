/*
 * Finds the visitor's own Ollama and the models in it that can run the
 * assistant. The browser talks to it directly; nothing passes through tiptil.
 */

export interface OllamaModel {
  name: string
  // Bytes on disk, a rough sign of how much memory it needs.
  size: number
  thinks: boolean
}

// - refused: Ollama runs, but does not accept requests from this page's address.
// - blocked: the visitor or the browser does not let this page reach it.
// - not-running: nothing answers at the address.
// - not-ollama: something else answers.
export type OllamaProblem = 'refused' | 'blocked' | 'not-running' | 'not-ollama' | 'bad-address'

export type OllamaConnection =
  | {
      ok: true
      models: OllamaModel[]
      // Models left out: they run on ollama.com, or cannot use tools.
      inCloud: number
      withoutTools: number
    }
  | { ok: false; problem: OllamaProblem }

/** The address without a path, or an empty string when it is not one. */
export const readOllamaUrl = (value: string): string => {
  const text = value.trim()
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`)
    return url.hostname && !url.username ? url.origin : ''
  } catch {
    return ''
  }
}

/** True for an address on the visitor's own computer. */
export const isThisComputer = (url: string): boolean => {
  try {
    const { hostname } = new URL(url)
    return hostname === 'localhost' || hostname === '[::1]' || /^127(\.\d+){3}$/.test(hostname)
  } catch {
    return false
  }
}

const isPermissionDenied = async (): Promise<boolean> => {
  // The permission has had several names; a browser throws for one it does not know.
  for (const name of ['loopback-network', 'local-network-access', 'local-network']) {
    try {
      const { state } = await navigator.permissions.query({ name: name as PermissionName })
      if (state === 'denied') return true
    } catch {
      // Not a permission in this browser.
    }
  }
  return false
}

/**
 * Why a request failed. A browser gives the same error for "nobody there" and
 * "refused", but a request without CORS gets through when somebody answers.
 */
const findProblem = async (url: string): Promise<OllamaProblem> => {
  try {
    await fetch(`${url}/api/tags`, { mode: 'no-cors' })
    return 'refused'
  } catch {
    return (await isPermissionDenied()) ? 'blocked' : 'not-running'
  }
}

interface ListedModel {
  name: string
  size?: number
  capabilities?: string[]
  // Set for a model that Ollama only passes on to ollama.com.
  remote_host?: string
}

// Older versions of Ollama do not list what a model can do.
const readCapabilities = async (url: string, model: ListedModel): Promise<string[]> => {
  if (model.capabilities) return model.capabilities
  try {
    const response = await fetch(`${url}/api/show`, { method: 'POST', body: JSON.stringify({ model: model.name }) })
    const { capabilities } = (await response.json()) as { capabilities?: string[] }
    return capabilities ?? []
  } catch {
    return []
  }
}

/** Asks Ollama for its models. In Chrome, the first request makes the browser ask the visitor. */
export const connectToOllama = async (address: string): Promise<OllamaConnection> => {
  const url = readOllamaUrl(address)
  if (!url) return { ok: false, problem: 'bad-address' }

  let response: Response
  try {
    response = await fetch(`${url}/api/tags`)
  } catch {
    return { ok: false, problem: await findProblem(url) }
  }

  const body = (await response.json().catch(() => null)) as { models?: ListedModel[] } | null
  if (!Array.isArray(body?.models)) return { ok: false, problem: 'not-ollama' }

  const local = body.models.filter(model => !model.remote_host)
  const described = await Promise.all(
    local.map(async model => ({ model, capabilities: await readCapabilities(url, model) })),
  )
  const usable = described.filter(({ capabilities }) => capabilities.includes('tools'))
  return {
    ok: true,
    models: usable
      .map(({ model, capabilities }) => ({
        name: model.name,
        size: model.size ?? 0,
        thinks: capabilities.includes('thinking'),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    inCloud: body.models.length - local.length,
    withoutTools: local.length - usable.length,
  }
}

/** The model to offer first: the largest one that can think, as the visitor chose to install it. */
export const suggestModel = (models: OllamaModel[]): OllamaModel | undefined =>
  [...models].sort((a, b) => Number(b.thinks) - Number(a.thinks) || b.size - a.size)[0]

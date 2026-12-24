import {
  DomainAvailabilityStatus,
  type DomainResult,
  type RdapVerification,
  type RegistrationPhase,
  type UnsureReason,
} from './types'
import { getThirdLevelOnlyZone } from './tld'
import { generateLink } from './utils'
import { RDAP_BROWSER_BLOCKED_TLDS, RDAP_EXTRA_SERVERS, RDAP_TIMEOUT_MS } from '~/config/appConfig'

const IANA_RDAP_DNS_BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json'

interface RdapBootstrap {
  services?: Array<[string[], string[]]>
}

export interface RdapSupport {
  rootTld: string
  supported: boolean
  baseUrl?: string
  errorMessage?: string
  // True when support is unknown because the bootstrap fetch failed, so
  // callers should ask again later instead of remembering "unsupported".
  retryable?: boolean
}

// Registry answers are untrusted and vary by server, so fields that servers
// get wrong are typed as unknown and checked where they are read.
interface RdapDomainResponse {
  // A number by the standard; some servers send "404".
  errorCode?: number | string
  objectClassName?: string
  ldhName?: string
  title?: unknown
  description?: unknown
  status?: unknown
  events?: unknown
}

let bootstrapPromise: Promise<RdapBootstrap> | null = null

const nowIso = (): string => new Date().toISOString()

const toLabels = (domain: string): string[] => domain.toLowerCase().split('.').filter(Boolean)

export const getRdapRootTld = (domain: string): string | null => {
  const labels = toLabels(domain)
  return labels.length > 1 ? (labels.at(-1) ?? null) : null
}

export const resetRdapBootstrapCacheForTests = () => {
  bootstrapPromise = null
}

// Settles with the promise, or rejects as soon as the signal aborts. The
// promise itself keeps running, so a shared one is safe to wait for.
const orAborted = <T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) return promise

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason)

    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })

    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

// Runs one request, including reading its body, with a time limit on top of
// the caller's own signal.
const withTimeout = async <T>(
  who: string,
  run: (signal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> => {
  callerSignal?.throwIfAborted()

  const controller = new AbortController()
  const { signal } = controller
  const onCallerAbort = () => controller.abort(callerSignal?.reason)
  const timer = setTimeout(
    () => controller.abort(new Error(`${who} did not answer within ${RDAP_TIMEOUT_MS / 1000} seconds.`)),
    RDAP_TIMEOUT_MS,
  )

  callerSignal?.addEventListener('abort', onCallerAbort, { once: true })

  try {
    return await orAborted(run(signal), signal)
  } catch (error) {
    // Some browsers reject fetch with their own AbortError instead of the reason.
    throw signal.aborted ? signal.reason : error
  } finally {
    clearTimeout(timer)
    callerSignal?.removeEventListener('abort', onCallerAbort)
  }
}

// One request serves every lookup of the page. It gets its own time limit but
// never a caller's signal: cancelling one lookup must not fail the others.
const fetchBootstrap = (callerSignal?: AbortSignal): Promise<RdapBootstrap> => {
  if (!bootstrapPromise) {
    const request = withTimeout('The IANA list of RDAP servers', async signal => {
      const response = await fetch(IANA_RDAP_DNS_BOOTSTRAP_URL, { headers: { Accept: 'application/json' }, signal })
      if (!response.ok) throw new Error(`RDAP bootstrap failed with HTTP ${response.status}`)

      const bootstrap = (await response.json()) as RdapBootstrap
      // Without this, a broken file would mark every ending as "no lookup".
      if (!Array.isArray(bootstrap?.services)) throw new Error('RDAP bootstrap has no list of services')
      return bootstrap
    })

    bootstrapPromise = request
    request.catch(() => {
      if (bootstrapPromise === request) bootstrapPromise = null
    })
  }

  return orAborted(bootstrapPromise, callerSignal)
}

const browserBlockedMessage = (rootTld: string) => `The .${rootTld} registry does not allow lookups from a browser.`

const isBrowserBlocked = (ending: string): boolean => RDAP_BROWSER_BLOCKED_TLDS.has(toLabels(ending).at(-1) ?? '')

/**
 * Finds the RDAP server for a domain or an ending. RFC 9224 asks for the
 * longest match by label, so an entry for com.br beats one for br. The IANA
 * list goes first; our own table only fills its gaps.
 */
export const resolveRdapBaseUrl = (bootstrap: RdapBootstrap, domain: string): string | null => {
  const servers = new Map<string, string[]>()
  for (const [endings, urls] of bootstrap.services ?? []) {
    for (const ending of endings) servers.set(toLabels(ending).join('.'), urls)
  }

  const labels = toLabels(domain)
  // lumen.com.br, com.br, br
  const suffixes = labels.map((_, index) => labels.slice(index).join('.'))

  for (const suffix of suffixes) {
    const urls = servers.get(suffix)
    const url = urls?.find(candidate => candidate.startsWith('https://')) ?? urls?.[0]
    // The page is served over https, where browsers block plain http requests.
    // .kg is listed with http only, and its server also answers over https.
    if (url) return url.replace(/^http:/, 'https:')
  }

  for (const suffix of suffixes) {
    const url = RDAP_EXTRA_SERVERS[suffix]
    if (url) return url
  }

  return null
}

export const buildRdapDomainUrl = (baseUrl: string, domain: string): string => {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return `${normalizedBase}domain/${encodeURIComponent(domain.toLowerCase())}`
}

export const getRdapSupportForRootTlds = async (
  rootTlds: string[],
  options: { signal?: AbortSignal } = {},
): Promise<Record<string, RdapSupport>> => {
  const normalizedRootTlds = Array.from(
    new Set(rootTlds.map(tld => tld.toLowerCase().replace(/^\.+/, '').trim()).filter(Boolean)),
  )

  if (normalizedRootTlds.length === 0) return {}

  try {
    const bootstrap = await fetchBootstrap(options.signal)

    return Object.fromEntries(
      normalizedRootTlds.map(rootTld => {
        if (isBrowserBlocked(rootTld)) {
          return [rootTld, { rootTld, supported: false, errorMessage: browserBlockedMessage(rootTld) }]
        }

        const baseUrl = resolveRdapBaseUrl(bootstrap, rootTld)

        return [
          rootTld,
          {
            rootTld,
            supported: Boolean(baseUrl),
            baseUrl: baseUrl ?? undefined,
            errorMessage: baseUrl ? undefined : `No RDAP service found for .${rootTld}.`,
          },
        ]
      }),
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)

    return Object.fromEntries(
      normalizedRootTlds.map(rootTld => [
        rootTld,
        {
          rootTld,
          supported: false,
          errorMessage: `RDAP bootstrap unavailable: ${errorMessage}`,
          retryable: true,
        },
      ]),
    )
  }
}

// Checked in this order; the first match wins. Many registries keep "pending
// delete" on a name for the whole redemption period, so it means the final
// days only when it stands without a redemption or restore status (ICANN, EPP
// status codes).
const PHASE_BY_STATUS: Array<[status: string, phase: RegistrationPhase]> = [
  ['redemptionperiod', 'redemption'],
  ['pendingrestore', 'redemption'],
  ['pendingdelete', 'pending-delete'],
  ['clienthold', 'on-hold'],
  ['serverhold', 'on-hold'],
]

const getPhase = (statuses: string[]): RegistrationPhase | undefined => {
  // Servers write "pending delete", "Pending Delete" or the EPP "pendingDelete".
  const present = new Set(statuses.map(status => status.toLowerCase().replace(/[^a-z]/g, '')))
  return PHASE_BY_STATUS.find(([status]) => present.has(status))?.[1]
}

const getExpiry = (events: unknown): string | undefined => {
  if (!Array.isArray(events)) return undefined

  for (const event of events as Array<{ eventAction?: unknown; eventDate?: unknown } | null>) {
    if (String(event?.eventAction).trim().toLowerCase() !== 'expiration') continue

    // Date.parse alone also accepts text such as "1", as the year 2001.
    const text = String(event?.eventDate)
    const time = /^\d{4}-\d{2}-\d{2}/.test(text) ? Date.parse(text) : NaN
    if (!Number.isNaN(time)) return new Date(time).toISOString()
  }

  return undefined
}

const MAX_NOTE_LENGTH = 200

// Registry text is untrusted: keep one line of plain characters. \p{C} covers
// line breaks, control characters and invisible direction marks.
const toPlainText = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .replace(/<[^>]*>/g, ' ')
        .replace(/[\p{C}\s]+/gu, ' ')
        .trim()
    : ''

const capText = (text: string): string =>
  text.length > MAX_NOTE_LENGTH ? `${text.slice(0, MAX_NOTE_LENGTH - 1).trimEnd()}…` : text

// Sentences that registries put in a 404 for a name that nobody can buy. Each
// must match from the start of a line, so that "Domain X is available for
// registration" and a general remark about reserved names never match. The
// domain itself is replaced by "name" first. Seen on 2026-12-24:
// - Radix endings and .my: "This name is not available for registration:",
//   then the reason, such as "Domain name is registry reserved"
// - .shop: "example.shop is a reserved name"
// - .ca, .sg and .blog, for reserved names only (a free premium word such as
//   casino.blog gets a plain "not found"): "The domain name requested has
//   usage restrictions applied to it. Please see your Registrar for more details."
const RESERVED_SENTENCE =
  /^(?:the |this )?(?:domain )?(?:name|domain) (?:is not available for registration\b|is (?:a )?(?:registry[- ])?reserved\b|requested has usage restrictions applied\b)/i

const getReservedNote = (body: RdapDomainResponse | undefined, domain: string): string | undefined => {
  const description = Array.isArray(body?.description) ? body.description : [body?.description]
  const lines = [body?.title, ...description].map(toPlainText).filter(Boolean)
  const start = lines.findIndex(line =>
    RESERVED_SENTENCE.test(line.toLowerCase().replaceAll(domain.toLowerCase(), 'name')),
  )

  // The reason can follow on the next line, so keep the rest as well.
  return start === -1 ? undefined : capText(lines.slice(start).join(' '))
}

// A 404 often comes with an empty or non-JSON body. The status code alone is
// the answer then; only a failing connection is an error.
const readOptionalJson = async (response: Response): Promise<RdapDomainResponse | undefined> => {
  try {
    return (await response.json()) as RdapDomainResponse
  } catch (error) {
    if (error instanceof Error && error.name === 'SyntaxError') return undefined
    throw error
  }
}

const askRegistry = async (baseUrl: string, domain: string, signal: AbortSignal): Promise<RdapVerification> => {
  const response = await fetch(buildRdapDomainUrl(baseUrl, domain), {
    headers: { Accept: 'application/rdap+json, application/json' },
    signal,
  })
  const answer = { checkedAt: nowIso(), baseUrl, httpStatus: response.status }
  const notFound = (body?: RdapDomainResponse): RdapVerification => ({
    ...answer,
    status: 'not_found',
    reservedNote: getReservedNote(body, domain),
  })

  if (response.status === 404) return notFound(await readOptionalJson(response))

  if (response.status === 429) {
    return { ...answer, status: 'rate_limited', errorMessage: 'RDAP service rate-limited the request.' }
  }

  if (!response.ok) {
    return { ...answer, status: 'error', errorMessage: `RDAP query failed with HTTP ${response.status}.` }
  }

  const data = (await response.json()) as RdapDomainResponse

  // Some servers wrap errors in a 200 response body.
  if (Number(data.errorCode) === 404) return notFound(data)

  const ldhName = data.ldhName?.toLowerCase().replace(/\.$/, '')
  const isOtherObject = data.objectClassName !== undefined && data.objectClassName !== 'domain'
  if (data.errorCode !== undefined || isOtherObject || (ldhName && ldhName !== domain.toLowerCase())) {
    return {
      ...answer,
      status: 'error',
      errorMessage: 'RDAP response was not a domain object for the requested name.',
    }
  }

  const domainStatuses = Array.isArray(data.status)
    ? data.status.filter((status): status is string => typeof status === 'string')
    : undefined

  return {
    ...answer,
    status: 'found',
    domainStatuses,
    phase: getPhase(domainStatuses ?? []),
    expiresAt: getExpiry(data.events),
  }
}

export const checkRdapDomain = async (
  domain: string,
  options: { signal?: AbortSignal } = {},
): Promise<RdapVerification> => {
  const rootTld = getRdapRootTld(domain)

  if (!rootTld) {
    return {
      status: 'unsupported',
      checkedAt: nowIso(),
      errorMessage: 'Domain does not contain a registrable TLD.',
    }
  }

  if (isBrowserBlocked(rootTld)) {
    return {
      status: 'unsupported',
      checkedAt: nowIso(),
      errorMessage: browserBlockedMessage(rootTld),
    }
  }

  let baseUrl: string | null = null

  try {
    baseUrl = resolveRdapBaseUrl(await fetchBootstrap(options.signal), domain)

    if (!baseUrl) {
      return {
        status: 'unsupported',
        checkedAt: nowIso(),
        errorMessage: `No RDAP service found for .${rootTld}.`,
      }
    }

    const server = baseUrl
    return await withTimeout(`The .${rootTld} registry`, signal => askRegistry(server, domain, signal), options.signal)
  } catch (error) {
    if (options.signal?.aborted) {
      throw error instanceof Error ? error : new Error(String(error))
    }

    return {
      status: 'error',
      checkedAt: nowIso(),
      baseUrl: baseUrl ?? undefined,
      errorMessage: error instanceof Error ? error.message : String(error),
    }
  }
}

export const isTransientRdapFailure = (verification?: RdapVerification): boolean =>
  verification?.status === 'error' || verification?.status === 'rate_limited'

/**
 * RDAP can be requested for a name that DNS shows as free or cannot decide,
 * once, or again after a transient failure (network, timeout, CORS, 429).
 * Registry support for the TLD is checked separately by the caller.
 *
 * Names that the registry does not sell at all (lumen.br instead of
 * lumen.com.br) are left out: the registry answers 404 for them, so a lookup
 * would reveal the name and settle nothing.
 */
export const canRequestRdapVerification = (result: DomainResult): boolean => {
  const isOpenQuestion =
    result.status === DomainAvailabilityStatus.AVAILABLE || result.status === DomainAvailabilityStatus.INDETERMINATE

  return (
    isOpenQuestion &&
    !getThirdLevelOnlyZone(result.domain) &&
    (!result.rdapVerification || isTransientRdapFailure(result.rdapVerification))
  )
}

// What the registry's answer makes of a result. A failed lookup says nothing
// about the name, so the status that DNS gave stands.
const judgeByRegistry = (
  result: DomainResult,
  verification: RdapVerification,
): { status: DomainAvailabilityStatus; reason: string } => {
  const detail = verification.errorMessage ? `: ${verification.errorMessage.replace(/\.$/, '')}.` : '.'

  switch (verification.status) {
    case 'found':
      return {
        status: DomainAvailabilityStatus.REGISTERED,
        reason: 'RDAP found a registry object. Marking as registered.',
      }
    case 'not_found':
      if (verification.reservedNote) {
        return {
          status: DomainAvailabilityStatus.RESERVED,
          reason: `RDAP did not find a registration object, but the registry does not sell the name: ${verification.reservedNote}`,
        }
      }
      if (getThirdLevelOnlyZone(result.domain)) {
        return {
          status: result.status,
          reason: 'RDAP did not find a registration object, but the registry only sells third-level names here.',
        }
      }
      return {
        status: DomainAvailabilityStatus.AVAILABLE,
        reason:
          'RDAP did not find a registration object. The registry has no record of the name; registrar verification is still recommended.',
      }
    case 'unsupported':
      return {
        status: result.status,
        reason: `RDAP verification is unsupported for this TLD${detail} Keeping the DNS result.`,
      }
    case 'rate_limited':
      return {
        status: result.status,
        reason: 'RDAP verification was rate-limited. Keeping the DNS result; the lookup can be retried.',
      }
    case 'error':
    default:
      return {
        status: result.status,
        reason: `RDAP verification failed${detail} Keeping the DNS result; the lookup can be retried.`,
      }
  }
}

export const applyRdapVerification = (result: DomainResult, verification: RdapVerification): DomainResult => {
  const { status, reason } = judgeByRegistry(result, verification)
  const unsureReason: UnsureReason | undefined =
    status === DomainAvailabilityStatus.INDETERMINATE ? result.unsureReason : undefined

  return {
    ...result,
    status,
    unsureReason,
    link: generateLink(result.domain, status),
    confidenceReasons: [...result.confidenceReasons, reason],
    rdapVerification: verification,
  }
}

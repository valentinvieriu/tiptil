import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import {
  applyRdapVerification,
  buildRdapDomainUrl,
  canRequestRdapVerification,
  checkRdapDomain,
  getRdapSupportForRootTlds,
  resetRdapBootstrapCacheForTests,
} from '~/composables/domain/rdap'
import { createResultCache, normalizeCheckRequest } from '~/composables/domain/cache'
import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'

const bootstrapResponse = (services: Array<[string[], string[]]>) => ({
  version: '1.0',
  services,
})

const jsonResponse = (status: number, body: unknown = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : String(status),
    headers: {
      get: (name: string) => {
        const lower = name.toLowerCase()
        if (lower === 'content-type') return 'application/rdap+json'
        return null
      },
    },
    json: async () => body,
  }) as Response

const withMockedFetch = async <T>(
  handler: (url: string, init?: RequestInit) => Response | Error | Promise<Response | Error>,
  run: () => Promise<T>,
): Promise<T> => {
  const originalFetch = globalThis.fetch
  resetRdapBootstrapCacheForTests()

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await handler(String(input instanceof Request ? input.url : input), init)
    if (response instanceof Error) throw response
    return response
  }) as typeof fetch

  try {
    return await run()
  } finally {
    resetRdapBootstrapCacheForTests()
    globalThis.fetch = originalFetch
  }
}

const availableResult = (domain = 'example.test'): DomainResult => ({
  domain,
  status: DomainAvailabilityStatus.AVAILABLE,
  error: false,
  link: `https://domainr.com/${domain}`,
  confidenceReasons: ['DNS confirmation supports availability.'],
  isParkedByNs: false,
  isParkedByTxt: false,
})

test('RDAP bootstrap resolves root TLD and builds the domain query URL', async () => {
  const calls: string[] = []

  const result = await withMockedFetch(
    url => {
      calls.push(url)

      if (url === 'https://data.iana.org/rdap/dns.json') {
        return jsonResponse(200, bootstrapResponse([[['uk'], ['https://rdap.nic.uk/']]]))
      }

      assert.equal(url, 'https://rdap.nic.uk/domain/mybiz.co.uk')
      return jsonResponse(404)
    },
    () => checkRdapDomain('mybiz.co.uk'),
  )

  assert.equal(result.status, 'not_found')
  assert.deepEqual(calls, ['https://data.iana.org/rdap/dns.json', 'https://rdap.nic.uk/domain/mybiz.co.uk'])
  assert.equal(
    buildRdapDomainUrl('https://rdap.example/rdap', 'Example.TEST'),
    'https://rdap.example/rdap/domain/example.test',
  )
})

test('RDAP support lookup reports bootstrap-backed TLDs before domain queries', async () => {
  const calls: string[] = []

  const support = await withMockedFetch(
    url => {
      calls.push(url)
      assert.equal(url, 'https://data.iana.org/rdap/dns.json')

      return jsonResponse(
        200,
        bootstrapResponse([
          [['com', 'net'], ['https://rdap.example/rdap']],
          [['test'], ['http://rdap.test/rdap']],
        ]),
      )
    },
    () => getRdapSupportForRootTlds(['.COM', 'unknown', 'test']),
  )

  assert.equal(calls.length, 1)
  assert.equal(support.com?.supported, true)
  assert.equal(support.com?.baseUrl, 'https://rdap.example/rdap')
  assert.equal(support.test?.supported, true)
  assert.equal(support.test?.baseUrl, 'http://rdap.test/rdap')
  assert.equal(support.unknown?.supported, false)
  assert.match(support.unknown?.errorMessage ?? '', /No RDAP bootstrap service/)
})

test('registries that block browser lookups are unsupported, never retryable', async () => {
  const calls: string[] = []

  const { support, verification } = await withMockedFetch(
    url => {
      calls.push(url)
      return jsonResponse(
        200,
        bootstrapResponse([
          [['fi'], ['https://rdap.fi/rdap/rdap']],
          [['com'], ['https://rdap.example/rdap']],
        ]),
      )
    },
    async () => ({
      support: await getRdapSupportForRootTlds(['fi', 'com']),
      verification: await checkRdapDomain('example.fi'),
    }),
  )

  assert.equal(support.fi?.supported, false)
  assert.equal(support.fi?.retryable, undefined)
  assert.match(support.fi?.errorMessage ?? '', /does not allow lookups from a browser/)
  assert.equal(support.com?.supported, true)

  // The blocked registry itself is never contacted: the browser would block it.
  assert.equal(verification.status, 'unsupported')
  assert.ok(calls.every(url => !url.includes('rdap.fi')))
  assert.equal(canRequestRdapVerification(applyRdapVerification(availableResult('example.fi'), verification)), false)
})

test('RDAP classifies found, not found, unsupported, rate limited, and network errors', async () => {
  const found = await withMockedFetch(
    url => {
      if (url === 'https://data.iana.org/rdap/dns.json') {
        return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))
      }

      return jsonResponse(200, {
        objectClassName: 'domain',
        ldhName: 'taken.test',
        status: ['active'],
      })
    },
    () => checkRdapDomain('taken.test'),
  )

  assert.equal(found.status, 'found')
  assert.deepEqual(found.domainStatuses, ['active'])

  const missing = await withMockedFetch(
    url => {
      if (url === 'https://data.iana.org/rdap/dns.json') {
        return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))
      }

      return jsonResponse(404)
    },
    () => checkRdapDomain('available.test'),
  )

  assert.equal(missing.status, 'not_found')
  assert.equal(missing.httpStatus, 404)

  const unsupported = await withMockedFetch(
    url => {
      assert.equal(url, 'https://data.iana.org/rdap/dns.json')
      return jsonResponse(200, bootstrapResponse([[['com'], ['https://rdap.example/rdap']]]))
    },
    () => checkRdapDomain('name.unknown'),
  )

  assert.equal(unsupported.status, 'unsupported')

  const rateLimited = await withMockedFetch(
    url => {
      if (url === 'https://data.iana.org/rdap/dns.json') {
        return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))
      }

      return jsonResponse(429)
    },
    () => checkRdapDomain('limited.test'),
  )

  assert.equal(rateLimited.status, 'rate_limited')
  assert.equal(rateLimited.httpStatus, 429)

  const failed = await withMockedFetch(
    url => {
      if (url === 'https://data.iana.org/rdap/dns.json') {
        return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))
      }

      return new TypeError('fetch failed')
    },
    () => checkRdapDomain('error.test'),
  )

  assert.equal(failed.status, 'error')
  assert.match(failed.errorMessage ?? '', /fetch failed/)
})

test('RDAP verification updates available DNS results conservatively', () => {
  const found = applyRdapVerification(availableResult('taken.test'), {
    status: 'found',
    checkedAt: '2026-04-25T00:00:00.000Z',
    baseUrl: 'https://rdap.example/rdap',
    httpStatus: 200,
  })

  assert.equal(found.status, DomainAvailabilityStatus.REGISTERED)
  assert.ok(found.confidenceReasons.some(reason => reason.includes('RDAP found a registry object')))

  const missing = applyRdapVerification(availableResult('open.test'), {
    status: 'not_found',
    checkedAt: '2026-04-25T00:00:00.000Z',
    baseUrl: 'https://rdap.example/rdap',
    httpStatus: 404,
  })

  assert.equal(missing.status, DomainAvailabilityStatus.AVAILABLE)
  assert.ok(missing.confidenceReasons.some(reason => reason.includes('RDAP did not find a registration object')))

  const failed = applyRdapVerification(availableResult('uncertain.test'), {
    status: 'error',
    checkedAt: '2026-04-25T00:00:00.000Z',
    errorMessage: 'CORS blocked request',
  })

  assert.equal(failed.status, DomainAvailabilityStatus.INDETERMINATE)
  assert.ok(failed.confidenceReasons.some(reason => reason.includes('RDAP verification failed')))
})

test('check request normalization trims, lowercases and dedupes TLDs', () => {
  const { normalizedDomain, sortedTLDs } = normalizeCheckRequest(' Example ', ['.COM', '.io', '.com'])

  assert.equal(normalizedDomain, 'example')
  assert.deepEqual(sortedTLDs, ['.com', '.io'])
})

test('result cache keeps definitive results only and expires them', () => {
  let now = 0
  const cache = createResultCache(1000, () => now)

  cache.set(availableResult('open.test'))
  cache.set({ ...availableResult('unsure.test'), status: DomainAvailabilityStatus.INDETERMINATE })

  assert.equal(cache.get('open.test')?.status, DomainAvailabilityStatus.AVAILABLE)
  assert.equal(cache.get('unsure.test'), undefined)

  // A domain that turns uncertain (e.g. RDAP failure) is evicted.
  cache.set({ ...availableResult('open.test'), status: DomainAvailabilityStatus.INDETERMINATE })
  assert.equal(cache.get('open.test'), undefined)

  cache.set(availableResult('stale.test'))
  now = 1000
  assert.equal(cache.get('stale.test'), undefined)
})

test('transient RDAP failures can be retried, definitive outcomes cannot', () => {
  const failed = applyRdapVerification(availableResult('retry.test'), {
    status: 'rate_limited',
    checkedAt: '2026-04-25T00:00:00.000Z',
    httpStatus: 429,
  })

  assert.equal(failed.status, DomainAvailabilityStatus.INDETERMINATE)
  assert.equal(canRequestRdapVerification(failed), true)

  const retried = applyRdapVerification(failed, {
    status: 'not_found',
    checkedAt: '2026-04-25T00:01:00.000Z',
    httpStatus: 404,
  })

  assert.equal(retried.status, DomainAvailabilityStatus.AVAILABLE)
  assert.equal(canRequestRdapVerification(retried), false)
  assert.equal(canRequestRdapVerification({ ...availableResult(), status: DomainAvailabilityStatus.REGISTERED }), false)
})

test('RDAP 200 responses are validated before counting as found', async () => {
  const bootstrap = jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))

  const wrapped404 = await withMockedFetch(
    url => (url.endsWith('dns.json') ? bootstrap : jsonResponse(200, { errorCode: 404, title: 'Not Found' })),
    () => checkRdapDomain('open.test'),
  )
  assert.equal(wrapped404.status, 'not_found')

  const otherName = await withMockedFetch(
    url =>
      url.endsWith('dns.json')
        ? bootstrap
        : jsonResponse(200, { objectClassName: 'domain', ldhName: 'different.test' }),
    () => checkRdapDomain('asked.test'),
  )
  assert.equal(otherName.status, 'error')

  const upperCaseName = await withMockedFetch(
    url =>
      url.endsWith('dns.json') ? bootstrap : jsonResponse(200, { objectClassName: 'domain', ldhName: 'TAKEN.TEST' }),
    () => checkRdapDomain('taken.test'),
  )
  assert.equal(upperCaseName.status, 'found')
})

test('RDAP bootstrap failure is reported as retryable, not unsupported', async () => {
  const support = await withMockedFetch(
    () => new TypeError('fetch failed'),
    () => getRdapSupportForRootTlds(['com']),
  )

  assert.equal(support.com?.supported, false)
  assert.equal(support.com?.retryable, true)
})

import { test, vi } from 'vite-plus/test'
import assert from 'node:assert/strict'

import {
  applyRdapVerification,
  buildRdapDomainUrl,
  canRequestRdapVerification,
  checkRdapDomain,
  getRdapRootTld,
  getRdapSupportForRootTlds,
  resetRdapBootstrapCacheForTests,
} from '~/composables/domain/rdap'
import { createResultCache, normalizeCheckRequest } from '~/composables/domain/cache'
import {
  DomainAvailabilityStatus,
  type DomainResult,
  type RdapVerification,
  type RdapVerificationStatus,
} from '~/composables/domain/types'
import { RDAP_BROWSER_BLOCKED_TLDS, RDAP_EXTRA_SERVERS, RDAP_TIMEOUT_MS } from '~/config/appConfig'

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
})

const unsureResult = (domain = 'example.test'): DomainResult => ({
  ...availableResult(domain),
  status: DomainAvailabilityStatus.INDETERMINATE,
  unsureReason: 'cannot-tell',
})

const verificationOf = (status: RdapVerificationStatus, extra: Partial<RdapVerification> = {}): RdapVerification => ({
  status,
  checkedAt: '2026-12-24T00:00:00.000Z',
  ...extra,
})

const BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json'

// Looks one name up at a registry that gives the same answer to everything.
const lookUp = (domain: string, answer: Response | Error) =>
  withMockedFetch(
    url =>
      url === BOOTSTRAP_URL
        ? jsonResponse(200, bootstrapResponse([[[domain.split('.').at(-1)!], ['https://rdap.example/']]]))
        : answer,
    () => checkRdapDomain(domain),
  )

const foundAnswer = (domain: string, body: Record<string, unknown> = {}) =>
  jsonResponse(200, { objectClassName: 'domain', ldhName: domain, ...body })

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
  // Browsers block plain http from an https page, so http entries are upgraded.
  assert.equal(support.test?.baseUrl, 'https://rdap.test/rdap')
  assert.equal(support.unknown?.supported, false)
  assert.match(support.unknown?.errorMessage ?? '', /No RDAP service found/)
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

test('RDAP verification updates DNS results with what the registry said', () => {
  const found = applyRdapVerification(availableResult('taken.test'), verificationOf('found'))
  assert.equal(found.status, DomainAvailabilityStatus.REGISTERED)
  assert.ok(found.confidenceReasons.some(reason => reason.includes('RDAP found a registry object')))

  const missing = applyRdapVerification(availableResult('open.test'), verificationOf('not_found'))
  assert.equal(missing.status, DomainAvailabilityStatus.AVAILABLE)
  assert.ok(missing.confidenceReasons.some(reason => reason.includes('RDAP did not find a registration object')))
})

test('a failed lookup keeps the status that DNS gave', () => {
  for (const status of ['error', 'rate_limited', 'unsupported'] as const) {
    const verification = verificationOf(status, { errorMessage: 'It did not work.' })
    const free = applyRdapVerification(availableResult(), verification)
    const unsure = applyRdapVerification(unsureResult(), verification)

    assert.equal(free.status, DomainAvailabilityStatus.AVAILABLE)
    assert.equal(free.link, availableResult().link)
    assert.deepEqual(free.rdapVerification, verification)
    assert.equal(unsure.status, DomainAvailabilityStatus.INDETERMINATE)
    assert.equal(unsure.unsureReason, 'cannot-tell')

    const retryable = status !== 'unsupported'
    assert.equal(canRequestRdapVerification(free), retryable)
    assert.equal(canRequestRdapVerification(unsure), retryable)
  }
})

test('the registry settles an unsure name in both directions', () => {
  const free = applyRdapVerification(unsureResult(), verificationOf('not_found'))
  assert.equal(free.status, DomainAvailabilityStatus.AVAILABLE)
  assert.equal(free.unsureReason, undefined)

  const taken = applyRdapVerification(unsureResult(), verificationOf('found'))
  assert.equal(taken.status, DomainAvailabilityStatus.REGISTERED)
  assert.equal(taken.unsureReason, undefined)
})

test('only open questions can be sent to a registry', () => {
  assert.equal(canRequestRdapVerification(availableResult()), true)
  assert.equal(canRequestRdapVerification(unsureResult()), true)

  for (const status of [
    DomainAvailabilityStatus.REGISTERED,
    DomainAvailabilityStatus.RESERVED,
    DomainAvailabilityStatus.ERROR,
  ]) {
    assert.equal(canRequestRdapVerification({ ...availableResult(), status }), false)
    // Not even after a failed lookup.
    assert.equal(
      canRequestRdapVerification({ ...availableResult(), status, rdapVerification: verificationOf('error') }),
      false,
    )
  }
})

test('a 404 does not free a name that the registry does not sell', () => {
  // registro.br answers 404 for lumen.br, but it only sells names such as lumen.com.br.
  const direct = unsureResult('lumen.br')
  assert.equal(canRequestRdapVerification(direct), false)
  assert.equal(
    applyRdapVerification(direct, verificationOf('not_found')).status,
    DomainAvailabilityStatus.INDETERMINATE,
  )

  assert.equal(canRequestRdapVerification(unsureResult('lumen.com.br')), true)
  assert.equal(
    applyRdapVerification(unsureResult('lumen.com.br'), verificationOf('not_found')).status,
    DomainAvailabilityStatus.AVAILABLE,
  )
})

test('RDAP status values give the phase of an expiring or suspended name', async () => {
  const phaseOf = async (...status: string[]) =>
    (await lookUp('taken.test', foundAnswer('taken.test', { status }))).phase

  assert.equal(await phaseOf('active'), undefined)
  assert.equal(await phaseOf('client transfer prohibited', 'server update prohibited'), undefined)
  assert.equal(await phaseOf('client transfer prohibited', 'redemption period'), 'redemption')
  assert.equal(await phaseOf('client hold'), 'on-hold')
  assert.equal(await phaseOf('inactive', 'server hold'), 'on-hold')
  assert.equal(await phaseOf('server hold', 'redemption period'), 'redemption')
  assert.equal(await phaseOf('pending delete', 'server hold'), 'pending-delete')

  // Case, spacing and the EPP spelling vary by server.
  assert.equal(await phaseOf('pendingDelete'), 'pending-delete')
  assert.equal(await phaseOf('Redemption Period'), 'redemption')
  assert.equal(await phaseOf('clientHold'), 'on-hold')
  assert.equal(await phaseOf('server_hold'), 'on-hold')
})

test('a name in redemption is not shown as about to be deleted', async () => {
  const phaseOf = async (...status: string[]) =>
    (await lookUp('taken.test', foundAnswer('taken.test', { status }))).phase

  // quietharbor.online on 2026-12-24, 12 days into its 30 days of redemption.
  assert.equal(
    await phaseOf(
      'inactive',
      'pending delete',
      'server transfer prohibited',
      'server update prohibited',
      'server hold',
      'redemption period',
    ),
    'redemption',
  )
  assert.equal(await phaseOf('pending delete', 'pending restore'), 'redemption')
  assert.equal(await phaseOf('pendingDelete', 'pendingRestore'), 'redemption')

  // Alone, it means that nobody can restore the name any more.
  assert.equal(await phaseOf('pending delete'), 'pending-delete')
})

test('the expiry date is kept only when it is a real date', async () => {
  const expiryOf = async (...events: unknown[]) =>
    (await lookUp('taken.test', foundAnswer('taken.test', { events }))).expiresAt

  assert.equal(
    await expiryOf(
      { eventAction: 'registration', eventDate: '2025-10-31T15:56:04.000Z' },
      { eventAction: 'expiration', eventDate: '2026-10-31T23:59:59.000Z' },
    ),
    '2026-10-31T23:59:59.000Z',
  )
  assert.equal(await expiryOf({ eventAction: 'expiration', eventDate: '2027-12-08' }), '2027-12-08T00:00:00.000Z')
  assert.equal(
    await expiryOf({ eventAction: 'expiration', eventDate: '2028-08-29T22:00:00+02:00' }),
    '2028-08-29T20:00:00.000Z',
  )

  assert.equal(await expiryOf(), undefined)
  assert.equal(await expiryOf(null, { eventAction: 'expiration' }), undefined)
  assert.equal(await expiryOf({ eventAction: 'expiration', eventDate: 'never' }), undefined)
  assert.equal(await expiryOf({ eventAction: 'expiration', eventDate: '1' }), undefined)
  assert.equal(await expiryOf({ eventAction: 'expiration', eventDate: '2026-13-45' }), undefined)
  assert.equal(await expiryOf({ eventAction: 'soft expiration', eventDate: '2027-07-12T00:00:00+00:00' }), undefined)
  assert.equal((await lookUp('taken.test', foundAnswer('taken.test', { events: 'none' }))).expiresAt, undefined)
})

// Bodies collected from the registries on 2026-12-24.
test('a 404 that says the name is not for sale makes it reserved', async () => {
  const reserved: Array<[domain: string, body: Record<string, unknown>, note: string]> = [
    [
      'lantern.fun',
      {
        errorCode: 404,
        title: 'Not Found',
        description: [
          'Domain Name: lantern.fun',
          'This name is not available for registration:',
          'Domain name is registry reserved',
        ],
      },
      'This name is not available for registration: Domain name is registry reserved',
    ],
    [
      'example.online',
      {
        title: 'Not Found',
        description: [
          'Domain Name: example.online',
          'This name is not available for registration:',
          'Registry Blocked',
        ],
      },
      'This name is not available for registration: Registry Blocked',
    ],
    [
      'example.shop',
      { title: 'Error in processing request', description: ['example.shop is a reserved name'] },
      'example.shop is a reserved name',
    ],
    [
      'example.ca',
      {
        title: '01044',
        description: [
          'The domain name requested has usage restrictions applied to it. Please see your Registrar for more details.',
        ],
      },
      'The domain name requested has usage restrictions applied to it. Please see your Registrar for more details.',
    ],
  ]

  for (const [domain, body, note] of reserved) {
    const verification = await lookUp(domain, jsonResponse(404, body))
    assert.equal(verification.status, 'not_found', domain)
    assert.equal(verification.reservedNote, note, domain)

    const result = applyRdapVerification(availableResult(domain), verification)
    assert.equal(result.status, DomainAvailabilityStatus.RESERVED, domain)
    assert.equal(canRequestRdapVerification(result), false, domain)
  }
})

test('every other "not found" wording leaves the name free', async () => {
  const radix = (domain: string) => [
    `Domain ${domain} is available for registration`,
    'Please visit https://rdap.radix.host/registrars/ for a list of accredited registrars',
  ]
  const bodies: Array<[domain: string, body: unknown]> = [
    ['lantern.online', { title: 'Not Found', description: radix('lantern.online') }],
    ['lantern.bh', { title: 'Not Found', description: radix('lantern.bh') }],
    ['reserved.online', { title: 'Not Found', description: radix('reserved.online') }],
    ['lantern.ua', { title: 'Not Found', description: ['Not Found'] }],
    ['lantern.kg', { title: 'Domain not found' }],
    ['lantern.pizza', { title: 'Object not found', description: ['Object not found'] }],
    ['copperleaf.nl', { objectClassName: 'domain', status: ['free'] }],
    ['copperleaf.fr', { title: 'NOT_FOUND_DOMAIN_NAME_WITH_NAME' }],
    ['copperleaf.pl', { title: 'Error processing request', description: ['Not found'] }],
    ['copperleaf.no', { title: 'Not found', description: ['Domain is not registered'] }],
    ['copperleaf.is', { title: 'not found', description: [''] }],
    ['lantern.shop', { title: 'Error in processing request', description: ['lantern.shop not found'] }],
    ['quietharbor.si', { title: "Domain 'quietharbor.si' not found" }],
    ['lantern.de', { title: 'No such domain.', description: [] }],
    // General remarks about reserved names say nothing about this one.
    ['open.test', { description: 'Domain not found. All rights reserved.' }],
    ['open.test', { description: ['Not found', 'If the name is reserved, ask your registrar.'] }],
    ['open.test', { description: ['Names not available for registration are listed on our site.'] }],
    ['open.test', { description: ['The name is not reserved'] }],
    ['open.test', { notices: [{ description: ['This name is not available for registration:'] }] }],
    ['open.test', { title: 404, description: [null, 7, {}] }],
    ['open.test', null],
  ]

  for (const [domain, body] of bodies) {
    const verification = await lookUp(domain, jsonResponse(404, body))
    assert.equal(verification.status, 'not_found', JSON.stringify(body))
    assert.equal(verification.reservedNote, undefined, JSON.stringify(body))
    assert.equal(
      applyRdapVerification(availableResult(domain), verification).status,
      DomainAvailabilityStatus.AVAILABLE,
      JSON.stringify(body),
    )
  }
})

test('the reserved note is short plain text', async () => {
  const verification = await lookUp(
    'open.test',
    jsonResponse(404, {
      description: [
        `This name is not available\n for\tregistration: <b>blocked</b> \u202Eby\u0000 us ${'x'.repeat(500)}`,
      ],
    }),
  )

  assert.match(verification.reservedNote ?? '', /^This name is not available for registration: blocked by us x+…$/)
  assert.equal(verification.reservedNote?.length, 200)
})

test('a 404 with an empty or non-JSON body still means not found', async () => {
  for (const body of ['', '<html><body><h1>Not Found</h1></body></html>']) {
    const verification = await lookUp('open.test', new Response(body, { status: 404 }))
    assert.equal(verification.status, 'not_found')
    assert.equal(verification.httpStatus, 404)
  }

  // A connection that breaks while the body arrives is a failure, not an answer.
  const broken = Object.assign(jsonResponse(404), { json: () => Promise.reject(new TypeError('network error')) })
  assert.equal((await lookUp('open.test', broken)).status, 'error')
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

test('reserved names are cached, and a failed lookup does not evict a free one', () => {
  const cache = createResultCache(1000, () => 0)

  cache.set({ ...availableResult('kept.test'), status: DomainAvailabilityStatus.RESERVED })
  assert.equal(cache.get('kept.test')?.status, DomainAvailabilityStatus.RESERVED)

  cache.set(applyRdapVerification(availableResult('open.test'), verificationOf('error')))
  assert.equal(cache.get('open.test')?.status, DomainAvailabilityStatus.AVAILABLE)
})

test('transient RDAP failures can be retried, definitive outcomes cannot', () => {
  const failed = applyRdapVerification(availableResult('retry.test'), verificationOf('rate_limited'))
  assert.equal(canRequestRdapVerification(failed), true)

  const retried = applyRdapVerification(failed, verificationOf('not_found'))
  assert.equal(retried.status, DomainAvailabilityStatus.AVAILABLE)
  assert.equal(canRequestRdapVerification(retried), false)
})

test('RDAP 200 responses are validated before counting as found', async () => {
  const bootstrap = jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/rdap']]]))

  const wrapped404 = await withMockedFetch(
    url => (url.endsWith('dns.json') ? bootstrap : jsonResponse(200, { errorCode: 404, title: 'Not Found' })),
    () => checkRdapDomain('open.test'),
  )
  assert.equal(wrapped404.status, 'not_found')

  // Some servers send the code as text.
  assert.equal((await lookUp('open.test', jsonResponse(200, { errorCode: '404' }))).status, 'not_found')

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

test('a broken server list is retried, not read as "no lookup"', async () => {
  let calls = 0

  await withMockedFetch(
    url => {
      if (url !== BOOTSTRAP_URL) return jsonResponse(404)
      calls += 1
      return jsonResponse(200, calls === 1 ? {} : bootstrapResponse([[['test'], ['https://rdap.example/']]]))
    },
    async () => {
      assert.equal((await getRdapSupportForRootTlds(['test'])).test?.retryable, true)
      assert.equal((await checkRdapDomain('open.test')).status, 'not_found')
      // From here on the list is known, so it is not fetched again.
      assert.equal((await checkRdapDomain('other.test')).status, 'not_found')
      assert.equal(calls, 2)
    },
  )
})

test('the longest matching ending picks the server, by whole labels', async () => {
  const services: Array<[string[], string[]]> = [
    [['br'], ['https://rdap.br.example/']],
    [['com.br'], ['http://rdap.com-br.example/', 'https://rdap.com-br.example/']],
  ]
  const askedFor = async (domain: string) => {
    const calls: string[] = []
    await withMockedFetch(
      url => {
        calls.push(url)
        return url === BOOTSTRAP_URL ? jsonResponse(200, bootstrapResponse(services)) : jsonResponse(404)
      },
      () => checkRdapDomain(domain),
    )
    return calls.at(-1)
  }

  assert.equal(await askedFor('lumen.com.br'), 'https://rdap.com-br.example/domain/lumen.com.br')
  assert.equal(await askedFor('lumen.net.br'), 'https://rdap.br.example/domain/lumen.net.br')
  assert.equal(await askedFor('lumen.xcom.br'), 'https://rdap.br.example/domain/lumen.xcom.br')

  // The page groups support by the last label, and full endings work too.
  assert.equal(getRdapRootTld('lumen.com.br'), 'br')
  const support = await withMockedFetch(
    () => jsonResponse(200, bootstrapResponse(services)),
    () => getRdapSupportForRootTlds(['br', '.com.br', 'com.fi']),
  )
  assert.equal(support.br?.baseUrl, 'https://rdap.br.example/')
  assert.equal(support['com.br']?.baseUrl, 'https://rdap.com-br.example/')
  assert.match(support['com.fi']?.errorMessage ?? '', /does not allow lookups from a browser/)
})

test('servers missing from the IANA list come from our own table', async () => {
  const listed: Array<[string[], string[]]> = [[['ch'], ['https://listed.example/']]]
  const support = await withMockedFetch(
    () => jsonResponse(200, bootstrapResponse(listed)),
    () => getRdapSupportForRootTlds(['ch', 'co', 'de']),
  )

  assert.equal(support.ch?.baseUrl, 'https://listed.example/')
  assert.equal(support.co?.baseUrl, 'https://rdap.registry.co/co/')
  assert.equal(support.de?.supported, false)

  for (const [ending, url] of Object.entries(RDAP_EXTRA_SERVERS)) {
    assert.match(url, /^https:\/\/.+\/$/, ending)
    assert.equal(RDAP_BROWSER_BLOCKED_TLDS.has(ending), false, ending)
  }
})

// A server that accepts the connection and never answers. The second kind
// also ignores the abort signal.
const hang = (init?: RequestInit) =>
  new Promise<never>((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
  })
const hangForGood = () => new Promise<never>(() => {})

const withFakeTimers = async (run: () => Promise<void>) => {
  vi.useFakeTimers()
  try {
    await run()
    assert.equal(vi.getTimerCount(), 0, 'no timer is left behind')
  } finally {
    vi.useRealTimers()
  }
}

test('a registry that never answers becomes a retryable error after the time limit', async () => {
  const bootstrap = bootstrapResponse([[['test'], ['https://rdap.example/']]])
  const stuck = [
    (init?: RequestInit) => hang(init),
    () => hangForGood(),
    // Headers arrive, the body does not.
    () => Object.assign(jsonResponse(404), { json: hangForGood }),
  ]

  for (const answer of stuck) {
    await withFakeTimers(() =>
      withMockedFetch(
        (url, init) => (url === BOOTSTRAP_URL ? jsonResponse(200, bootstrap) : answer(init)),
        async () => {
          let settled = false
          const lookup = checkRdapDomain('slow.test').finally(() => (settled = true))

          await vi.advanceTimersByTimeAsync(RDAP_TIMEOUT_MS - 1)
          assert.equal(settled, false)
          await vi.advanceTimersByTimeAsync(1)

          const verification = await lookup
          assert.equal(verification.status, 'error')
          assert.equal(verification.errorMessage, 'The .test registry did not answer within 10 seconds.')

          const row = applyRdapVerification(availableResult('slow.test'), verification)
          assert.equal(row.status, DomainAvailabilityStatus.AVAILABLE)
          assert.equal(canRequestRdapVerification(row), true)
        },
      ),
    )
  }
})

test('a server list that never loads times out and is fetched again later', async () => {
  let calls = 0

  await withFakeTimers(() =>
    withMockedFetch(
      (url, init) => {
        if (url !== BOOTSTRAP_URL) return jsonResponse(404)
        calls += 1
        return calls === 1 ? hang(init) : jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/']]]))
      },
      async () => {
        const waiting = Promise.all([checkRdapDomain('one.test'), getRdapSupportForRootTlds(['test'])])
        await vi.advanceTimersByTimeAsync(RDAP_TIMEOUT_MS)
        const [verification, support] = await waiting

        assert.equal(verification.status, 'error')
        assert.equal(support.test?.retryable, true)
        assert.equal(calls, 1)

        assert.equal((await checkRdapDomain('one.test')).status, 'not_found')
        assert.equal(calls, 2)
      },
    ),
  )
})

test('one cancelled lookup does not cancel the shared server list', async () => {
  let releaseBootstrap = () => {}
  let calls = 0

  await withMockedFetch(
    async (url, init) => {
      if (url !== BOOTSTRAP_URL) return jsonResponse(404)
      calls += 1
      assert.equal(init?.signal?.aborted, false)
      await new Promise<void>(resolve => (releaseBootstrap = resolve))
      assert.equal(init?.signal?.aborted, false)
      return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/']]]))
    },
    async () => {
      const controller = new AbortController()
      const cancelled = checkRdapDomain('one.test', { signal: controller.signal })
      const other = checkRdapDomain('two.test')

      controller.abort()
      await assert.rejects(cancelled, { name: 'AbortError' })

      releaseBootstrap()
      assert.equal((await other).status, 'not_found')
      assert.equal(calls, 1)
    },
  )
})

test('cancelling stops a lookup that the registry has not answered', async () => {
  const controller = new AbortController()
  let registrySignal: AbortSignal | null | undefined

  await withMockedFetch(
    (url, init) => {
      if (url === BOOTSTRAP_URL) {
        return jsonResponse(200, bootstrapResponse([[['test'], ['https://rdap.example/']]]))
      }
      registrySignal = init?.signal
      queueMicrotask(() => controller.abort())
      return hang(init)
    },
    async () => {
      await assert.rejects(checkRdapDomain('one.test', { signal: controller.signal }), { name: 'AbortError' })
      assert.equal(registrySignal?.aborted, true)
    },
  )
})

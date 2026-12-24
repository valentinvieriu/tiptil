import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { interpretCombinedResults } from '~/composables/domain/analysis/interpretation'
import { analyzeTxtRecordsForParking, isParkingNameserver } from '~/composables/domain/analysis/parking'
import {
  DNS_RECORD_TYPE_NS,
  DNS_RECORD_TYPE_SOA,
  DNS_RECORD_TYPE_TXT,
  DNS_STATUS_NOERROR,
  DNS_STATUS_NXDOMAIN,
  DNS_STATUS_SERVFAIL,
} from '~/composables/domain/constants'
import { DomainAvailabilityStatus } from '~/composables/domain/types'
import type { DnsResponse } from '~/utils/DohResolver'

const baseResponse = (status: number, overrides: Partial<DnsResponse> = {}): DnsResponse => ({
  Status: status,
  TC: false,
  RD: true,
  RA: true,
  AD: false,
  CD: false,
  Question: [],
  ...overrides,
})

const fulfilled = (provider: string, queryType: number, value: DnsResponse) => ({
  status: 'fulfilled' as const,
  provider,
  queryType,
  value,
})

test('requires independent resolver agreement before pending availability', () => {
  const result = interpretCombinedResults({
    domain: 'private-example.test',
    providerResults: [
      fulfilled('Cloudflare', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Cloudflare', DNS_RECORD_TYPE_SOA, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Cloudflare', DNS_RECORD_TYPE_TXT, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Google', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_SERVFAIL)),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.INDETERMINATE)
})

test('marks available candidates as pending confirmation when resolvers agree on NXDOMAIN', () => {
  const result = interpretCombinedResults({
    domain: 'available-candidate.test',
    providerResults: [
      fulfilled('Cloudflare', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Google', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Quad9', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.PENDING_CONFIRMATION)
})

test('exact NS answers are strong registration evidence', () => {
  const result = interpretCombinedResults({
    domain: 'registered.test',
    providerResults: [
      fulfilled(
        'Cloudflare',
        DNS_RECORD_TYPE_NS,
        baseResponse(DNS_STATUS_NOERROR, {
          Answer: [
            {
              name: 'registered.test.',
              type: DNS_RECORD_TYPE_NS,
              TTL: 300,
              data: 'ns1.example.net.',
            },
          ],
        }),
      ),
      fulfilled(
        'Google',
        DNS_RECORD_TYPE_NS,
        baseResponse(DNS_STATUS_NOERROR, {
          Answer: [
            {
              name: 'registered.test.',
              type: DNS_RECORD_TYPE_NS,
              TTL: 300,
              data: 'ns1.example.net.',
            },
          ],
        }),
      ),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.REGISTERED)
})

test('NOERROR with authority-only SOA is treated as inconclusive, not registered', () => {
  const result = interpretCombinedResults({
    domain: 'nodata.test',
    providerResults: [
      fulfilled(
        'Cloudflare',
        DNS_RECORD_TYPE_NS,
        baseResponse(DNS_STATUS_NOERROR, {
          Authority: [
            {
              name: 'test.',
              type: DNS_RECORD_TYPE_SOA,
              TTL: 300,
              data: 'ns1.test. hostmaster.test. 1 7200 3600 1209600 3600',
            },
          ],
        }),
      ),
      fulfilled('Google', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.INDETERMINATE)
})

test('premium TXT evidence wins over availability-looking noise', () => {
  const result = interpretCombinedResults({
    domain: 'premium.test',
    providerResults: [
      fulfilled(
        'Cloudflare',
        DNS_RECORD_TYPE_TXT,
        baseResponse(DNS_STATUS_NOERROR, {
          Answer: [
            {
              name: 'premium.test.',
              type: DNS_RECORD_TYPE_TXT,
              TTL: 300,
              data: 'premium-domain domain-for-sale',
            },
          ],
        }),
      ),
      fulfilled('Google', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.PREMIUM)
})

test('a resolver mixing NXDOMAIN with NOERROR/NODATA does not vote available', () => {
  const result = interpretCombinedResults({
    domain: 'mixed-nodata.test',
    providerResults: [
      fulfilled('Cloudflare', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Cloudflare', DNS_RECORD_TYPE_SOA, baseResponse(DNS_STATUS_NOERROR)),
      fulfilled('Google', DNS_RECORD_TYPE_NS, baseResponse(DNS_STATUS_NXDOMAIN)),
      fulfilled('Google', DNS_RECORD_TYPE_SOA, baseResponse(DNS_STATUS_NXDOMAIN)),
    ],
    isKnownWildcardTld: false,
    primaryProviderNames: ['Cloudflare'],
  })

  assert.equal(result.status, DomainAvailabilityStatus.INDETERMINATE)
})

test('parking nameservers match by suffix and skip general-purpose registrar DNS', () => {
  assert.equal(isParkingNameserver('ns1.bodis.com.'), true)
  assert.equal(isParkingNameserver('NS2.SEDOPARKING.COM'), true)
  assert.equal(isParkingNameserver('dns1.failed-whois-verification.namecheap.com'), true)
  assert.equal(isParkingNameserver('dns1.registrar-servers.com'), false)
  assert.equal(isParkingNameserver('ns1.wordpress.com'), false)
  assert.equal(isParkingNameserver('notbodis.com'), false)
})

test('TXT analysis needs both restrictive SPF and a registrar marker to call parking', () => {
  const txt = (...values: string[]) =>
    baseResponse(DNS_STATUS_NOERROR, {
      Answer: values.map(data => ({ name: 'parked.test.', type: DNS_RECORD_TYPE_TXT, TTL: 300, data })),
    })

  assert.equal(analyzeTxtRecordsForParking(txt('v=spf1 -all')).isParked, false)
  assert.equal(analyzeTxtRecordsForParking(txt('v=spf1 -all', 'sedoparking')).isParked, true)
  assert.equal(analyzeTxtRecordsForParking(txt('google-site-verification=abc')).hasActiveUsageIndicators, true)
  assert.equal(analyzeTxtRecordsForParking(txt('this domain-for-sale')).isPremium, true)
})

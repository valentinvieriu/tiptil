import { test } from 'vite-plus/test'
import assert from 'node:assert/strict'

import { DomainAvailabilityStatus, type DomainResult } from '~/composables/domain/types'
import { splitParkedFirst, splitUnsureByCause } from '~/utils/resultGroups'

const make = (overrides: Partial<DomainResult> = {}): DomainResult => ({
  domain: 'lumen.store',
  status: DomainAvailabilityStatus.INDETERMINATE,
  error: false,
  link: '',
  confidenceReasons: [],
  isParkedByNs: false,
  isParkedByTxt: false,
  providerStatuses: [
    { name: 'Google', ok: true },
    { name: 'Cloudflare', ok: true },
  ],
  ...overrides,
})

test('unsure rows split by cause and keep their order', () => {
  const down = [
    { name: 'Google', ok: false },
    { name: 'Cloudflare', ok: false },
  ]
  const split = splitUnsureByCause([
    make({ domain: 'lumen.a', providerStatuses: down }),
    make({ domain: 'lumen.br' }),
    make({ domain: 'lumen.b' }),
    make({ domain: 'lumen.c', providerStatuses: down }),
  ])
  assert.deepEqual(
    split['no-answer'].map(r => r.domain),
    ['lumen.a', 'lumen.c'],
  )
  assert.deepEqual(
    split['not-sold-here'].map(r => r.domain),
    ['lumen.br'],
  )
  assert.deepEqual(
    split['cannot-tell'].map(r => r.domain),
    ['lumen.b'],
  )
})

test('parked taken rows come first, others keep their order', () => {
  const taken = (domain: string, parked = false) =>
    make({ domain, status: DomainAvailabilityStatus.REGISTERED, isParkedByNs: parked })
  const { parked, rest } = splitParkedFirst([
    taken('lumen.com'),
    taken('lumen.app', true),
    taken('lumen.net'),
    taken('lumen.xyz', true),
  ])
  assert.deepEqual(
    parked.map(r => r.domain),
    ['lumen.app', 'lumen.xyz'],
  )
  assert.deepEqual(
    rest.map(r => r.domain),
    ['lumen.com', 'lumen.net'],
  )
})

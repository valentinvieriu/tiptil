import type { DnsResponse } from '~/utils/DohResolver'
import { DNS_RECORD_TYPE_TXT } from '../constants'
import type { TxtAnalysisResult } from '../types'

// --- Parking Detection Data ---
// Derived from https://raw.githubusercontent.com/MISP/misp-warninglists/main/lists/parking-domain-ns/list.json
// Entries are matched as suffixes (ns1.bodis.com matches bodis.com). Default
// DNS of general-purpose registrars/hosts (Namecheap registrar-servers.com,
// NameSilo dnsowl.com, WordPress.com, one.com, Strato rzone.de, ...) was removed
// from the upstream list: those nameservers serve live sites, so they are not
// parking evidence.
const PARKING_NAMESERVER_SUFFIXES = [
  'above.com',
  'afternic.com',
  'alter.com',
  'bodis.com',
  'brainydns.com',
  'brandbucket.com',
  'chookdns.com',
  'cnomy.com',
  'commonmx.com',
  'dan.com',
  'day.biz',
  'dingodns.com',
  'dne.com',
  'dnslink.com',
  'dnsnuts.com',
  'dnsspark.com',
  'domain-for-sale.at',
  'domain-for-sale.se',
  'domaincntrol.com',
  'domainhasexpired.com',
  'domainist.com',
  'domainmarket.com',
  'domainmx.com',
  'domainorderdns.nl',
  'domainparking.ru',
  'domainrecover.com',
  'dsredirection.com',
  'dsredirects.com',
  'eftydns.com',
  'emailverification.info',
  'emu-dns.com',
  'expiereddnsmanager.com',
  'expirationwarning.net',
  'expired.uniregistry-dns.com',
  'fabulous.com',
  'failed-whois-verification.namecheap.com',
  'fastpark.net',
  'gname.net',
  'hastydns.com',
  'hostresolver.com',
  'ibspark.com',
  'kirklanddc.com',
  'koaladns.com',
  'magpiedns.com',
  'malkm.com',
  'milesmx.com',
  'mytrafficmanagement.com',
  'namedynamics.net',
  'nameprovider.net',
  'ndsplitter.com',
  'ns01.cashparking.com',
  'ns02.cashparking.com',
  'ns1.domain-is-4-sale-at-domainmarket.com',
  'ns1.domain.io',
  'ns1.namefind.com',
  'ns1.park.do',
  'ns1.pql.net',
  'ns1.smartname.com',
  'ns1.sonexo.eu',
  'ns1.undeveloped.com',
  'ns2.domain.io',
  'ns2.namefind.com',
  'ns2.park.do',
  'ns2.pql.net',
  'ns2.smartname.com',
  'ns2.sonexo.com',
  'ns2.undeveloped.com',
  'ns3.tppns.com',
  'ns4.tppns.com',
  'nsresolution.com',
  'panamans.com',
  'park1.encirca.net',
  'park2.encirca.net',
  'parkdns1.internetvikings.com',
  'parkdns2.internetvikings.com',
  'parking-page.net',
  'parking.namecheap.com',
  'parking1.ovh.net',
  'parking2.ovh.net',
  'parkingcrew.net',
  'parkingpage.namecheap.com',
  'parkingspa.com',
  'parklogic.com',
  'parktons.com',
  'perfectdomain.com',
  'quokkadns.com',
  'redirectdom.com',
  'redmonddc.com',
  'renewyourname.net',
  'rentondc.com',
  'rookdns.com',
  'searchfusion.com',
  'searchreinvented.com',
  'securetrafficrouting.com',
  'sedo.com',
  'sedoparking.com',
  'smtmdns.com',
  'snparking.ru',
  'squadhelp.com',
  'sslparking.com',
  'tacomadc.com',
  'taipandns.com',
  'thednscloud.com',
  'torresdns.com',
  'trafficcontrolrouter.com',
  'trustednam.es',
  'uniregistrymarket.link',
  'verify-contact-details.namecheap.com',
  'voodoo.com',
  'weaponizedcow.com',
  'wombatdns.com',
  'your-browser.this-domain.eu',
  'ztomy.com',
]

export const isParkingNameserver = (nameserver: string): boolean => {
  const normalized = nameserver.toLowerCase().replace(/\.$/, '')
  return PARKING_NAMESERVER_SUFFIXES.some(suffix => normalized === suffix || normalized.endsWith(`.${suffix}`))
}

// TXT is only queried at the zone apex, so name-scoped policies (_dmarc,
// _domainkey) are never visible here; only apex-level markers are checked.
interface TxtPattern {
  pattern: RegExp
  label: string
}

const TXT_PATTERNS: Record<'SPF' | 'REGISTRAR' | 'PREMIUM' | 'ACTIVE_USAGE', TxtPattern[]> = {
  // Restrictive SPF policies
  SPF: [{ pattern: /^v=spf1\s+(?!.*[?~+]).*-all$/i, label: 'Restrictive SPF Policy (-all)' }],
  // Explicit registrar parking indicators
  REGISTRAR: [
    { pattern: /parkingcrew/i, label: 'ParkingCrew Parking Service' },
    { pattern: /sedoparking/i, label: 'Sedo Parking Service' },
    { pattern: /domain_control_validation/i, label: 'Domain Control Validation' },
    { pattern: /parking_verification|domain[-_]?parking/i, label: 'Registrar Parking Marker' },
  ],
  // Premium domain markers
  PREMIUM: [
    { pattern: /premium[-_]?domain/i, label: 'Premium Domain Marker' },
    { pattern: /domain[-_]?for[-_]?sale/i, label: 'Domain For Sale Marker' },
    { pattern: /inquire.*purchase/i, label: 'Domain Purchase Inquiry' },
    { pattern: /domainbroker/i, label: 'Domain Broker Reference' },
    { pattern: /reserve[d]?[-_]?domain/i, label: 'Reserved Domain' },
  ],
  // Active domain usage signals
  ACTIVE_USAGE: [
    { pattern: /google-site-verification=/i, label: 'Google Site Verification' },
    { pattern: /ms=ms\d+/i, label: 'Microsoft Verification' },
    { pattern: /facebook-domain-verification=/i, label: 'Facebook Domain Verification' },
    { pattern: /apple-domain-verification=/i, label: 'Apple Domain Verification' },
    { pattern: /docusign=.+/i, label: 'DocuSign Verification' },
    { pattern: /stripe-verification=/i, label: 'Stripe Verification' },
  ],
}

const PARKED_CONFIDENCE_THRESHOLD = 40
const CATEGORY_CONFIDENCE = { SPF: 25, REGISTRAR: 30 } as const

/**
 * Analyzes apex TXT records for parking patterns, premium domain indicators,
 * and active usage signals.
 */
export const analyzeTxtRecordsForParking = (data: DnsResponse): TxtAnalysisResult => {
  const txtValues = (data.Answer ?? [])
    .filter(record => record.type === DNS_RECORD_TYPE_TXT && typeof record.data === 'string')
    .map(record => record.data.trim().replace(/^"|"$/g, ''))

  const matchedPatterns = new Set<string>()
  const matchedCategories = new Set<keyof typeof TXT_PATTERNS>()

  txtValues.forEach(txtData => {
    ;(Object.keys(TXT_PATTERNS) as Array<keyof typeof TXT_PATTERNS>).forEach(category => {
      TXT_PATTERNS[category].forEach(({ pattern, label }) => {
        if (!pattern.test(txtData)) return
        matchedPatterns.add(label)
        matchedCategories.add(category)
      })
    })
  })

  const confidence = Math.min(
    100,
    (matchedCategories.has('SPF') ? CATEGORY_CONFIDENCE.SPF : 0) +
      (matchedCategories.has('REGISTRAR') ? CATEGORY_CONFIDENCE.REGISTRAR : 0),
  )

  return {
    isParked: confidence >= PARKED_CONFIDENCE_THRESHOLD,
    isPremium: matchedCategories.has('PREMIUM'),
    confidence,
    matchedPatterns: Array.from(matchedPatterns),
    hasActiveUsageIndicators: matchedCategories.has('ACTIVE_USAGE'),
  }
}

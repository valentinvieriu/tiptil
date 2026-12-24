// DNS Provider Configuration
export interface ProviderConfig {
  name: string
  baseUrl: string
  headers: Record<string, string>
  // Extra URL parameters, sent with every query.
  params?: Record<string, string>
}

export const PROVIDERS = {
  cloudflare: {
    name: 'Cloudflare',
    baseUrl: 'https://cloudflare-dns.com/dns-query',
    headers: { Accept: 'application/dns-json' },
  },
  // Quad9 answers NXDOMAIN for names on its threat-blocking lists, so an
  // NXDOMAIN from it is not pure registry evidence. Keep it out of the active
  // set.
  quad9: {
    name: 'Quad9',
    baseUrl: 'https://dns.quad9.net/dns-query',
    headers: { Accept: 'application/dns-json' },
  },
  // Google passes part of the visitor's IP address on to the domain's own
  // nameservers, unless the query gives it an empty network to pass on.
  google: {
    name: 'Google',
    baseUrl: 'https://dns.google/resolve',
    headers: { Accept: 'application/dns-json' },
    params: { edns_client_subnet: '0.0.0.0/0' },
  },
} satisfies Record<string, ProviderConfig>

// Order matters: the first is asked first for every name, the second confirms.
export const ACTIVE_DOH_PROVIDER_KEYS = ['cloudflare', 'google'] as const
export const ACTIVE_DOH_PROVIDERS = ACTIVE_DOH_PROVIDER_KEYS.map(key => PROVIDERS[key])

// Timeout and retry settings for one DNS query. Only a timeout, a network
// failure, HTTP 429 and HTTP 5xx are retried.
export const DNS_QUERY_TIMEOUT_MS = 2500
export const DNS_QUERY_RETRIES = 1
export const DNS_RETRY_DELAY_MS = 250
// The for-sale record is a bonus on a result that is already decided, so it
// gets one short attempt.
export const FOR_SALE_TIMEOUT_MS = 1500

// Endings whose registry answers for names nobody registered (a wildcard).
// Evidence (2026-12-24): NS and DS for a random name were asked at Cloudflare
// and Google for all 179 endings in utils/tlds.ts and this file. Only these
// two gave NOERROR; every other ending gave NXDOMAIN. The checker does not use
// this list, it tests the ending itself; the page uses it for its wording.
export const KNOWN_WILDCARD_TLDS = new Set(['.ph', '.ws'])

// ccTLD registries that sell (almost) only third-level names such as com.br
// or co.za. A second-level label directly under them is NXDOMAIN in DNS and
// usually 404 in RDAP, yet it cannot be registered, so NXDOMAIN there must not
// be read as availability. Evidence (2026-09-23): at most 2 of 10 mega-brand
// labels (google, facebook, amazon, ...) are delegated directly under each of
// these, versus 7-10 for open ccTLDs.
// Maps each such TLD to the zone where names are actually sold.
export const THIRD_LEVEL_ONLY_TLDS: Record<string, string> = {
  bd: 'com.bd',
  br: 'com.br',
  bw: 'co.bw',
  eg: 'com.eg',
  gh: 'com.gh',
  il: 'co.il',
  kh: 'com.kh',
  lb: 'com.lb',
  mm: 'com.mm',
  mz: 'co.mz',
  np: 'com.np',
  ye: 'com.ye',
  za: 'co.za',
  zm: 'co.zm',
  zw: 'co.zw',
}

// RDAP servers listed in the IANA bootstrap that a browser cannot use, because
// they omit the CORS header (Access-Control-Allow-Origin) on "not found"
// answers or on every answer. A free name gets a 404, the browser blocks it,
// and the lookup can never succeed, so these are treated as offering no
// lookup instead of a failure worth retrying. Evidence (2026-12-05): a random
// unregistered name was queried with Origin: https://tiptil.app at every
// bootstrap server for the app's endings. ar, cx, fi, ke, lb, ly, sd, uz and
// zm answered 404 without the header (fi and most others do send it on 200).
// mg redirects to plain http, na answers 403, and ng timed out.
export const RDAP_BROWSER_BLOCKED_TLDS = new Set([
  'ar',
  'cx',
  'fi',
  'ke',
  'lb',
  'ly',
  'mg',
  'na',
  'ng',
  'sd',
  'uz',
  'zm',
])

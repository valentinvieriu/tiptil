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
// Their names, as the page writes them. The first service answers for most taken
// names alone; the second is asked about names that look free or odd.
export const DNS_SERVICES = ACTIVE_DOH_PROVIDERS.map(provider => provider.name)

// Timeout and retry settings for one DNS query. Only a timeout, a network
// failure, HTTP 429 and HTTP 5xx are retried.
export const DNS_QUERY_TIMEOUT_MS = 2500
export const DNS_QUERY_RETRIES = 1
export const DNS_RETRY_DELAY_MS = 250
// The for-sale record is a bonus on a result that is already decided, so it
// gets one short attempt.
export const FOR_SALE_TIMEOUT_MS = 1500

// ccTLD registries that sell (almost) only third-level names such as com.br
// or co.za. A second-level label directly under them is NXDOMAIN in DNS and
// usually 404 in RDAP, yet it cannot be registered, so NXDOMAIN there must not
// be read as availability.
// Maps each such TLD to the zone where names are actually sold. tiptil offers
// that zone (utils/tlds.ts) and reads old links, stored selections and typed
// names such as lumen.br as lumen.com.br.
// Evidence (2026-12-24): at most 1 of 10 mega-brand labels (google, facebook,
// amazon, ...) is delegated directly under each of these, versus 7-10 for most
// open ccTLDs. A low count alone is no proof: .ir and .sy also have 1, but
// sell direct names. Each mapped zone answers in DNS, has well-known brands
// delegated under it, and gives NXDOMAIN for a random label. co.bw and co.zm
// have no SOA of their own: their names sit in the bw and zm zones.
// bd and eg were here until their registries' own shops sold direct names
// (domain.eg and bdia.btcl.com.bd, checked 2026-12-24). kh and mz can follow:
// their rules allow direct names, but DNS shows very few.
export const THIRD_LEVEL_ONLY_TLDS: Record<string, string> = {
  br: 'com.br',
  bw: 'co.bw',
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

// Time limit for one registry lookup, and for loading the IANA server list.
// Slow registries answered in 3-4 seconds; a stuck one must not stall a batch.
export const RDAP_TIMEOUT_MS = 10_000

// Registry RDAP servers that work from a browser but are missing from the IANA
// bootstrap. The bootstrap wins when it lists the ending. Only the registry's
// own server (or that of the company that runs it for them) belongs here,
// because the page tells the visitor that only the registry sees the name.
//
// A wrong entry is dangerous: a server that does not hold an ending answers
// 404 for every name, and that reads as "free". So each entry must pass both
// tests, sent with Origin: https://tiptil.app: a taken name gives 200, a
// random free name gives 404, both with Access-Control-Allow-Origin: *.
// Evidence (2026-12-24), google.<ending> and one random name each: co, ch, kz,
// my, rs, sk and us passed. deployment.rdap.org lists the same servers as
// working but unlisted. io and me passed the same test earlier that day; a
// repeat was not possible, because that server had by then blocked our address
// for a day (429 without the CORS header) after about a hundred requests.
//
// Tested and left out:
// - de: no CORS header on any answer. ru: the header names another site.
// - af, bw, mz: no CORS header on 404. sy: sends the header twice, which
//   browsers reject.
// - ae, tn: answer 404 for names that are taken.
// - mn: only 429, so nothing is known.
// No official server was found for the other endings (at, be, cn, dk, es, eu,
// it, jp, nz, se, za and more). Hosts such as rdap.eu or rdap.de belong to
// other people; never add one by guessing.
export const RDAP_EXTRA_SERVERS: Record<string, string> = {
  ch: 'https://rdap.nic.ch/',
  co: 'https://rdap.registry.co/co/',
  io: 'https://rdap.identitydigital.services/rdap/',
  kz: 'https://rdap.nic.kz/',
  me: 'https://rdap.identitydigital.services/rdap/',
  my: 'https://rdap.mynic.my/rdap/',
  rs: 'https://rdap.rnids.rs/',
  sk: 'https://rdap.sk-nic.sk/sk/',
  us: 'https://rdap.nic.us/',
}

// Registry lookups that start by themselves, for one name, once the visitor
// agreed. They stay well below the hundred or so after which a registry blocked
// our address for a day.
export const MAX_AUTO_REGISTRY_LOOKUPS = 10

// Names in one list that a visitor types or a link holds.
export const MAX_LISTED_NAMES = 30
// Up to this many domains, a list is checked with every ending at once. A longer
// one starts with a few endings, and only names with a free one get the rest.
export const MAX_DOMAINS_AT_ONCE = 90

// Names that an agent or the AI model compares: how many in one go, and with how
// many endings.
export const MAX_COMPARED_NAMES = 12
export const MAX_COMPARED_ENDINGS = 6
// Used when the visitor's own selection is too long to compare.
export const DEFAULT_COMPARED_ENDINGS = ['.com', '.io', '.dev', '.app']

// The assistant runs on the visitor's own Ollama.
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434'
// Room for the instructions, the thoughts and the tool results. Ollama's own default can be
// so small that it silently forgets the instructions.
export const ASSISTANT_CONTEXT_TOKENS = 32_768
// Rounds of thinking and tool use for one search.
export const MAX_ASSISTANT_STEPS = 6

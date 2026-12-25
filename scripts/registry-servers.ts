// Writes app/config/registryServers.ts: which registry server answers for each
// ending that tiptil offers. The page needs this to know where a lookup is
// possible, and with the list on board it can know that without a request.
// Run `npm run registries` after a change to the endings, and now and then.
import { writeFileSync } from 'node:fs'
import { countryTLDs, customTLDs, popularTLDs } from '../app/utils/tlds.ts'

const SOURCE = 'https://data.iana.org/rdap/dns.json'
const TARGET = new URL('../app/config/registryServers.ts', import.meta.url)

const response = await fetch(SOURCE)
if (!response.ok) throw new Error(`${SOURCE} answered ${response.status}`)
const { publication, services } = (await response.json()) as {
  publication: string
  services: Array<[endings: string[], urls: string[]]>
}

const roots = new Set([...popularTLDs, ...countryTLDs, ...customTLDs].map(ending => ending.split('.').at(-1)!))
const servers = services
  .flatMap(([endings, urls]) => endings.map(ending => [ending, urls.find(url => url.startsWith('https:')) ?? urls[0]!]))
  // An entry for one level down, such as com.br, would beat the one for br.
  .filter(([ending]) => roots.has(ending!.split('.').at(-1)!))
  .map(([ending, url]) => [ending!, url!.replace(/^http:/, 'https:')] as const)
  .sort(([a], [b]) => a.localeCompare(b))

const lines = servers.map(([ending, url]) => `  ${/^[a-z]+$/.test(ending) ? ending : `'${ending}'`}: '${url}',`)
writeFileSync(
  TARGET,
  `// Written by \`npm run registries\` from ${SOURCE}\n// (published ${publication.slice(0, 10)}). Do not edit it: corrections belong in\n// RDAP_EXTRA_SERVERS and RDAP_BROWSER_BLOCKED_TLDS in appConfig.ts.\nexport const REGISTRY_SERVERS: Record<string, string> = {\n${lines.join('\n')}\n}\n`,
)
console.log(`${servers.length} of ${roots.size} registries offer a lookup. Published ${publication}.`)

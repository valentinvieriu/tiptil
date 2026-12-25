# Tiptil - Check domain names without tipping anyone off

[tiptil.app](https://tiptil.app) is a private domain availability checker built with Nuxt 4. It checks a name with many endings (top-level domains) at once, and it does so through DNS. Nothing that you type goes into the search box of a company that sells domains.

*Tiptil* is Romanian for "on tiptoe": quietly, without making a sound.

## Why Tiptil?

Traditional domain searches often involve querying domain registrars directly, which can:
1. Leave a trace of your search history
2. Potentially influence domain pricing based on perceived interest
3. In some cases, lead to domain front-running

Tiptil takes a different approach:

- It uses DNS over HTTPS (DoH) to check domain availability directly from your browser
- Cloudflare and Google each get a DNS question, as they do for every website that people visit. No registrar search and no WHOIS server is involved
- No tiptil server sees what you type, and there is no account and no tracking

## How It Works

Your browser asks two public DNS over HTTPS resolvers directly, and no tiptil server sees the lookups:

1. It asks Cloudflare which nameservers the domain has. If there are some, the domain is taken.
2. If there are none, it asks Google for a record that the registry itself answers. This finds domains that are registered but have broken nameservers.
3. A domain counts as "likely free" only when both resolvers say that it does not exist. If they disagree or do not answer, tiptil says "unsure".

For more certainty, you can ask the registry (RDAP). The registry can then log the domain, your IP address and the time, so tiptil asks you first. If you say yes for each search, it settles the first 10 free or unsure domains of a name by itself.

**Note:** DNS cannot prove that a domain is free. Domains that are reserved, expired a short time ago or switched off can look free, and DNS does not show a higher price. Always check with a registrar before you decide.

## Features

- One sheet for all your ideas: every name is a row, every ending is a column. Type several names with commas between them, sort them by an ending, and share them all with one link
- 159 endings: popular, country (with `.co.uk`, `.com.au` and others that are sold one level down) and modern
- The sheet survives a refresh and is gone when you close the tab. Names that you save stay on your device
- Type a few words in place of a name, and tiptil joins them and checks the names that this gives
- Optional name ideas from an AI model on your own computer, through [Ollama](https://ollama.com). It is off until you connect it in the settings, and every idea is checked before you see it as free
- Ready for AI agents: in a browser with WebMCP, an agent in the same tab can check and compare names, choose endings, and save the results. Only you can agree to ask a registry. See [`llms.txt`](public/llms.txt)
- Fast, client-side processing
- Responsive design for desktop and mobile use

## Development

The controls are [UI SDK](https://ui-sdk.dev) components, which also describe themselves to agents. The library is a beta, so its version is pinned.

You need Node 22.12 or newer (`.nvmrc` has the exact version).

```bash
npm install
npm run dev        # http://localhost:3000
```

Before you commit:

```bash
npm run check      # format, lint and types (Vite+)
npm run typecheck  # types in Vue templates
npm test
```

The look follows a short [design brief](DESIGN.md). To find a colour, a size or a line, run `npm run tokens <word>`, for example `npm run tokens border` (Node 22.18 or newer).

The page knows which registries offer a lookup from `app/config/registryServers.ts`, so it can say so without a request. `npm run registries` writes that file again from the public list of IANA. Run it from time to time.

## Production

The site is static. The build writes plain files to `.output/public`, and Cloudflare serves them.

```bash
npm run build
npm run preview    # build, then serve it locally as Cloudflare does
npm run deploy
```

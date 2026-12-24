# Tiptil - Check domain names without tipping anyone off

[tiptil.app](https://tiptil.app) is a private domain availability checker built with Nuxt 4. It lets you check the availability of a name across many Top-Level Domains (TLDs) without telling a domain registrar which name you are looking at.

*Tiptil* is Romanian for "on tiptoe": quietly, without making a sound.

## Why Tiptil?

Traditional domain searches often involve querying domain registrars directly, which can:
1. Leave a trace of your search history
2. Potentially influence domain pricing based on perceived interest
3. In some cases, lead to domain front-running

Tiptil takes a different approach:

- It uses DNS over HTTPS (DoH) to check domain availability directly from your browser
- This method is more discreet and doesn't interact with domain registrars' WHOIS servers
- It allows you to scout for domains without alerting registrars or potential competitors

## How It Works

Your browser asks two public DNS over HTTPS resolvers directly, and no tiptil server sees the lookups:

1. It asks Cloudflare which nameservers the domain has. If there are some, the domain is taken.
2. If there are none, it asks Google for a record that the registry itself answers. This finds domains that are registered but have broken nameservers.
3. A domain counts as "likely free" only when both resolvers say that it does not exist. If they disagree or do not answer, tiptil says "unsure".

For more certainty, you can ask the registry (RDAP). The registry can then log the domain, your IP address and the time, so tiptil asks you first.

**Note:** DNS cannot prove that a domain is free. Domains that are reserved, expired a short time ago or switched off can look free, and DNS does not show a higher price. Always check with a registrar before you decide.

## Features

- Check domain availability across multiple TLDs simultaneously
- Choose from popular, country-specific, and custom modern TLDs
- Stealth checking using DNS over HTTPS
- Ready for AI agents: in a browser with WebMCP, an agent in the same tab can type a name, choose endings, run the check, and filter and save the results. Only you can agree to ask a registry. See [`llms.txt`](public/llms.txt)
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

## Production

The site is static. The build writes plain files to `.output/public`, and Cloudflare serves them.

```bash
npm run build
npm run preview    # build, then serve it locally as Cloudflare does
npm run deploy
```

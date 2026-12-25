# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hobby developers who care about privacy and like to use the right technology for the job. They usually want to name a side project, tool or experiment. They want to see which endings of a name are still free, and they do not want a registrar, or anyone else, to learn which name they are considering.

These users want to know how an answer was reached, not only what it is. The DNS-over-HTTPS approach and its limits are part of what they value.

## Product Purpose

Tiptil (tiptil.app) checks whether a name is still free across many top-level domains (TLDs) at once. It does not use registrar or WHOIS lookups. Instead, the visitor's own browser asks public DNS-over-HTTPS (DoH) resolvers.

Tiptil exists because a registrar search can leave a trail and signal interest in a name. In some cases this invites front-running, where someone registers the name first to resell it.

Tiptil is free and has no revenue. Success means people trust the answers, including an honest "unsure", and come back the next time they need a name.

## Positioning

The way tiptil checks a name is the privacy guarantee. Lookups go straight from the browser to public resolvers (Cloudflare and Google), so no tiptil server sees the name, and nothing goes into the search box of a company that sells domains. Do not claim more than that: Cloudflare gets the DNS question, and Cloudflare also sells domains. Tiptil presents each answer as an inference from DNS, with its limits stated: "free" means DNS strongly suggests nobody registered the name, not that the registry guarantees it. A registry check (RDAP) gives more certainty, but only as an explicit, informed choice by the visitor.

The name is Romanian for "on tiptoe": quietly, without making a sound.

## Operating Context

- Core flow: type a name, or several with commas between them → each becomes a row on one sheet, with a mark for each chosen ending → the open row shows one domain in full, first the best one: the answer, how tiptil knows, and the next step → the visitor can ask the registry about free and unsure names (RDAP, after consent) → register through a registrar link, or save the name to a shortlist.
- The sheet is for comparing. A link can hold up to 30 names, a column head sorts them by one ending, and a name can be taken off with one press.
- A few words in place of a name are never refused. Without an AI model, tiptil joins them and checks the names that this gives. With one, it suggests names.
- Name suggestions are an extra, off by default. They come from an AI model that the visitor runs with Ollama and connects in the settings. This is a better search, not a chat: one request gives one set of names on the sheet, and each name is checked with DNS. With AI off, the page mentions it only to someone who types a description.
- One page. Settings, the endings, the saved names and the explanation open in a panel over it. The evidence for a domain stands on the sheet itself. Checks run in a Web Worker in the browser. Definitive results are cached per domain for 5 minutes.
- Saved names and recent searches are kept in `localStorage` on the visitor's device only. The sheet itself is kept in `sessionStorage`, which the browser empties when the tab closes. A saved name shows how old its answer is.
- Hosting: static files on Cloudflare at tiptil.app. There is no Worker script and Workers Logs are off, so no code or log of tiptil's own sees a request. Cloudflare, as the host, still receives each page request. A search lives in the URL fragment (`#name=`), which browsers do not send. A hand-written `?name=` link does send the name to Cloudflare before the page moves it into the fragment.
- Registrar links are for convenience only and carry no affiliate relationship: Namecheap for the TLDs it supports, and domainr.com otherwise. A for-sale name links to the address its owner published in DNS, when there is one. A link sends the name to that site only when the visitor clicks it.

## Capabilities and Constraints

Hard commitments (confirmed; future work must never break these):

- **Browser-only lookups.** DNS checks go from the visitor's browser straight to public DoH resolvers. No tiptil server sits in between. The page copy "Nothing passes through us" must stay true.
- **Zero tracking.** No analytics, no accounts and no third-party requests on page load. Fonts are bundled for this reason. Saved names and history stay on the device.
- **Registry contact needs consent.** Which registries offer a lookup is part of the page, so nobody is asked about that, not even IANA, before the visitor agrees. RDAP lookups reveal the exact name to the registry, so they happen only after the visitor explicitly agrees. The consent screen says what the registry can log (the name, the IP address and the time), and an agreement for good is remembered on the device. An AI agent that uses the page, or the visitor's own AI model, cannot agree for the visitor. The visitor can agree for one time or for good. After an agreement for good, tiptil asks by itself about the first 10 free or unsure domains of each name, so that a doubt is settled without another press. The same choice is a switch in the settings, and switching it off stops the lookups at once.
- **AI stays on the visitor's side.** tiptil talks only to an Ollama address that the visitor entered, lists only models that run there (not Ollama's cloud models), and loads no AI code before the first request.

Status words used in the product: **free** (DNS suggests available), **confirmed** (the registry has no record), **unsure** (DNS cannot tell), **taken**, **for sale** (taken; the owner says so in DNS), **parked** (taken, maybe for sale), **expiring** (the registration ended, but nobody else can register it yet), **reserved** (nobody has it, but the registry does not sell it), **error**. Expiring and reserved come only from a registry lookup. There is no word for premium prices, because neither DNS nor RDAP shows them.

Constraints:

- Classification stays conservative: tiptil prefers "unsure" to a false "free". Details are in CLAUDE.md.
- Recursive DNS cannot prove registry availability. Reserved, premium, blocked or registry-policy names can still appear at checkout.
- Some registries sell names only one level down (for example `.br` → `com.br`). tiptil offers the ending that is really sold.
- Registries can block an address after too many lookups. tiptil asks each registry server one question at a time and stops after a failure.
- Two resolvers are active (Cloudflare, Google). Quad9 is configured but excluded, because it answers NXDOMAIN ("no such domain") for names on its threat-blocking lists.
- The UI is in English only.

## Brand Commitments

- Name: **tiptil**, written in lowercase in the interface. Page title: "Tiptil - Check which domain names are free, in private".
- Brand assets: `public/brand/tiptil-wordmark-night.svg`, `tiptil-wordmark-day.svg`, `tiptil-wordmark-mono.svg`, `tiptil-icon.svg`, `tiptil-favicon.svg`, and the `app/components/TiptilMark.vue` component.
- Voice as it appears in the shipped copy (seen in the code, not separately confirmed at init): quiet and plain; lowercase headings written as questions or asides ("is your name still free?"); honest about uncertainty ("likely free", "DNS can't prove it"); tells the visitor what an action reveals before they take it.

## Evidence on Hand

- `README.md` explains why tiptil exists (trail, price signalling, front-running).
- `tests/` has tests for how DNS responses are interpreted, how results are presented, and RDAP. They show classification behaviour, not accuracy rates.
- There are no testimonials, user counts, press coverage, accuracy benchmarks or measured false-positive rates. Future work must not invent them or claim precise accuracy figures.

## Product Principles

1. **Privacy is how it works, not a marketing claim.** Tiptil removes every step that could reveal a name to a third party. When a step cannot be removed, tiptil asks first and says what the step reveals.
2. **Honest over flattering.** Tiptil shows "unsure" instead of a false "free", and says clearly what DNS can and cannot prove.
3. **Show how it works.** The audience likes the technology, so tiptil explains how it reached each answer (resolvers, second checks, RDAP) where this helps the visitor decide.
4. **Right tool for each step.** DNS is for the quiet first check. The registry is for when the visitor wants certainty. The registrar is for when the visitor is ready to buy.
5. **Free and self-contained.** There are no accounts and no server-side user data, and nothing in tiptil is designed to earn money.

## Accessibility & Inclusion

No formal conformance target has been set. WCAG 2.2 AA was offered at init and not made a requirement.

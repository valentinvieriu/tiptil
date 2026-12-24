# Tiptil Agent Guide

## App Overview

Tiptil (tiptil.app) is a Nuxt 4 domain availability checker. Users enter a second-level domain label, choose TLD groups, and the app checks each fully-qualified domain in a Web Worker using DNS over HTTPS providers.

The app intentionally avoids registrar/WHOIS lookups in the normal flow. Results are inferred from recursive DNS responses, so `available` means "DNS strongly suggests availability" rather than a registry-authoritative answer.

The site is static: Nitro's `static` preset writes `.output/public`, and Cloudflare serves those files without a Worker script. `~` points to `app/`.

## Key Files

- `app/pages/index.vue`: main UI orchestration, progress display, cancellation, grouped results.
- `app/components/DomainForm.vue`: domain label validation and TLD group selection.
- `app/components/DomainResult.vue`: one result row, its actions and the evidence note.
- `app/components/RegistryConsent.vue`: the question before a registry is contacted.
- `app/composables/useDomainCheck.ts`: Vue state, worker lifecycle, cache, cancellation, grouped results.
- `app/composables/domainCheck.worker.ts`: batch processing, concurrency limiting, per-domain worker progress.
- `app/composables/domain/checker.ts`: decides what to ask, and in which order.
- `app/composables/domain/analysis/interpretation.ts`: pure rules that turn DNS answers into a status (`decideStatus`).
- `app/composables/domain/analysis/forSale.ts`: reads the owner's `_for-sale` TXT record (RFC 10023) as untrusted text.
- `app/composables/domain/analysis/parking.ts`: suffix-matched parking nameservers.
- `app/composables/domain/dns.ts`: DoH querying, retries, error classification.
- `app/composables/domain/rdap.ts`: IANA bootstrap, RDAP lookup, reserved names, registration phase, retry eligibility.
- `app/composables/domain/cache.ts`: request normalization and the per-domain result cache.
- `app/composables/domain/tld.ts`: longest-suffix match, and the ending that a registry really sells (`.br` → `.com.br`).
- `app/composables/domain/types.ts`: the contract between the engine and the page.
- `app/utils/DohResolver.ts`: low-level DoH resolver wrapper.
- `app/utils/registryQueue.ts`: asks each registry server one question at a time and stops after a failure.
- `app/utils/resultPresentation.ts`, `app/utils/resultGroups.ts`: every word and group the page shows for a result.
- `app/config/appConfig.ts`: provider URLs, timeout/retry settings, third-level-only ccTLDs, extra RDAP servers.
- `app/utils/tlds.ts`: TLD groups and registrar-link support list.
- `app/utils/urlState.ts`: the search link format (`#name=…&tlds=…`), read and written by `app/pages/index.vue`.
- `app/utils/webmcp.ts`: WebMCP tools (`check_domains`, `get_results`, `verify_with_registry`) registered on `document.modelContext` (Chrome, behind `chrome://flags/#enable-webmcp-testing`) with `navigator.modelContext` as a fallback; they drive the page through a host object in `app/pages/index.vue`.
- `public/llms.txt`: the agent guide for links, WebMCP tools and `data-*` attributes; keep it in step with the two files above.

## Current Availability Procedure

1. The UI expands a base label plus selected TLDs into full domains; results cached per domain (definitive statuses only, 5 min) are reused and only the rest go to the worker.
2. `useDomainCheck` starts `domainCheck.worker.ts` and receives incremental progress/results. The worker checks 25 domains at a time.
3. Ask the first resolver (Cloudflare) for NS. Nameservers for exactly this name mean `registered`; most taken names need only this one query.
4. Anything else goes to the second resolver (Google) as a DS query. The registry's own zone answers DS, so a registered name with broken nameservers cannot look free. An unclear answer (SERVFAIL, timeout) leads to the question that a resolver has not had yet.
5. An empty NOERROR counts as proof that the name exists only after a random name under the same ending got NXDOMAIN. Each ending is tested once per run. On a wildcard ending (`.ph`), `available` needs no delegation at both resolvers and the same address as a random name.
6. `decideStatus` applies the rules in order: any proof of existence → `registered`; NXDOMAIN from two different resolvers and no hint of existence → `available`; the rest → `indeterminate`, with `unsureReason` `no-answer` (another try can help) or `cannot-tell` (it cannot).
7. Second-level names under registries that only sell third-level names (`THIRD_LEVEL_ONLY_TLDS`) are never `available`. The page offers and checks the sold ending (`com.br`) instead.
8. A `registered` name with working nameservers gets one more query for its `_for-sale` record. A missing answer changes nothing.
9. RDAP is opt-in, after consent, for `available` and `indeterminate` rows. "Not found" confirms a free name or marks it `reserved` when the registry says it does not sell it. "Found" makes it `registered`, with a phase when it is expiring or on hold. A failed lookup never changes the DNS status, is not cached and can be retried.

Important limitation: recursive DNS cannot prove registry availability. NXDOMAIN is a strong signal, but expired, reserved, premium-priced, blocked, switched-off and registry-policy cases need RDAP or a registrar. DNS cannot show a premium price at all.

## Development Commands

- Install: `npm install` (Node 22.12 or newer; `.nvmrc` pins the version)
- Dev server: `npm run dev`
- Format, lint and type check: `npm run check` (`npx vp check --fix` repairs formatting)
- Type check with Vue templates: `npm run typecheck`
- Test: `npm test` (Vitest through Vite+; one run: `npx vp test run`)
- Build: `npm run build`
- Preview as Cloudflare serves it: `npm run preview`
- Deploy: `npm run deploy`

`vite.config.ts` is for Vite+ only (tests, lint, format). Nuxt ignores it, so app build settings belong in `nuxt.config.ts`. After a Nuxt update, open one `#name=` link on the built page: `nuxt.config.ts` works around nuxt/nuxt#36916, and the build stops if Nuxt changes that code.

## Working Conventions

- Preserve user changes in the worktree. Do not revert unrelated edits.
- Keep domain classification conservative: prefer `indeterminate` over false `available`.
- Avoid direct registrar lookups unless the feature explicitly calls for an authoritative confirmation mode.
- When changing availability logic, add or update focused tests in `tests/domain-interpretation.test.ts` and `tests/domain-checker.test.ts`. `tests/domain-invariants.test.ts` checks the promises with random faults; do not weaken it to make a change pass.
- Ask registries sparingly, also in tests: one company often runs one RDAP server for many endings and can block an address for a day.
- Keep provider-specific behavior centralized in `app/config/appConfig.ts` or `app/composables/domain/dns.ts`.

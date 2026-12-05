# Tiptil Agent Guide

## App Overview

Tiptil (tiptil.app) is a Nuxt 3 domain availability checker. Users enter a second-level domain label, choose TLD groups, and the app checks each fully-qualified domain in a Web Worker using DNS over HTTPS providers.

The app intentionally avoids registrar/WHOIS lookups in the normal flow. Results are inferred from recursive DNS responses, so `available` means "DNS strongly suggests availability" rather than a registry-authoritative answer.

## Key Files

- `pages/index.vue`: main UI orchestration, progress display, cancellation, grouped results.
- `components/DomainForm.vue`: domain label validation and TLD group selection.
- `components/DomainResult.vue`: status badges, parking indicators, confidence reason tooltip.
- `composables/useDomainCheck.ts`: Vue state, worker lifecycle, cache, cancellation, grouped results.
- `composables/domainCheck.worker.ts`: batch processing, concurrency limiting, per-domain worker progress.
- `composables/domain/checker.ts`: core per-domain availability procedure.
- `composables/domain/dns.ts`: DoH querying, retries, error classification, wildcard DNS helper.
- `composables/domain/analysis/interpretation.ts`: scoring and final status selection.
- `composables/domain/analysis/parking.ts`: parking/premium TXT and nameserver heuristics (suffix-matched parking nameservers).
- `composables/domain/rdap.ts`: IANA bootstrap, RDAP lookup, retry eligibility.
- `composables/domain/cache.ts`: request normalization and the per-domain result cache.
- `utils/DohResolver.ts`: low-level DoH resolver wrapper.
- `config/appConfig.ts`: provider URLs, timeout/retry settings, known wildcard TLDs, third-level-only ccTLDs.
- `utils/tlds.ts`: TLD groups and registrar-link support list.
- `utils/urlState.ts`: the search link format (`#name=…&tlds=…`), read and written by `pages/index.vue`.
- `utils/webmcp.ts`: WebMCP tools (`check_domains`, `get_results`, `verify_with_registry`) registered on `document.modelContext` (Chrome, behind `chrome://flags/#enable-webmcp-testing`) with `navigator.modelContext` as a fallback; they drive the page through a host object in `pages/index.vue`.
- `public/llms.txt`: the agent guide for links, WebMCP tools and `data-*` attributes; keep it in step with the two files above.

## Current Availability Procedure

1. The UI expands a base label plus selected TLDs into full domains; results cached per domain (definitive statuses only, 5 min) are reused and only the rest go to the worker.
2. `useDomainCheck` starts `domainCheck.worker.ts` and receives incremental progress/results.
3. The worker checks domains concurrently with a small limiter.
4. Each domain is checked by `checkDomainAvailability`.
5. The checker queries NS and SOA on every configured DoH provider. TXT (parking/premium/active-usage labels) is only queried when exact NS/SOA evidence shows the name exists.
6. `interpretCombinedResults` groups sub-signals by resolver so each provider gets one vote; repeated query types from one resolver are not treated as independent consensus. A resolver votes `available` only with NXDOMAIN and no NOERROR/SERVFAIL/error rcode for the apex, and any NOERROR from any resolver blocks availability.
7. Domains that initially look available are put into `pending_confirmation`.
8. Confirmation (candidates only): second-level names under registries that only sell third-level names (`THIRD_LEVEL_ONLY_TLDS`, e.g. `.br` → `com.br`) become `indeterminate`. Otherwise the random-subdomain wildcard probe runs, and SOA is re-queried only for providers whose primary SOA answer was not NXDOMAIN; answers already collected are reused, because re-asking the same resolver mostly returns its own negative-cache entry.
9. `available` requires SOA NXDOMAIN from every provider and no wildcard; exact SOA/NS evidence makes it `registered`; anything else is `indeterminate`.
10. Opt-in RDAP can then mark `available` rows `registered`/confirmed; transient RDAP failures (error, 429) are not cached and can be retried.

Important limitation: recursive DNS cannot prove registry availability. NXDOMAIN is a strong signal, but registrar/reservation, premium, blocked, reserved, wildcarded, DNSSEC-broken, and registry-policy cases need authoritative RDAP/EPP/WHOIS or registrar checks for high precision.

## Development Commands

- Install: `npm install`
- Test: `npm test` (node:test; TypeScript is transpiled by the esbuild hook in `tests/ts-loader.mjs`)
- Dev server: `npm run dev`
- Build: `npm run build`
- Preview Cloudflare target: `npm run preview`
- Deploy: `npm run deploy`
- Cloudflare types: `npm run cf-typegen`

## Working Conventions

- Preserve user changes in the worktree. Do not revert unrelated edits.
- Keep domain classification conservative: prefer `indeterminate` over false `available`.
- Avoid direct registrar lookups unless the feature explicitly calls for an authoritative confirmation mode.
- When changing availability logic, add or update focused tests around DNS response interpretation if test infrastructure exists or is introduced.
- Keep provider-specific behavior centralized in `config/appConfig.ts` or `composables/domain/dns.ts`.

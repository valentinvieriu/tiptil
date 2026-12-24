# Tiptil Agent Guide

## App Overview

Tiptil (tiptil.app) is a Nuxt 4 domain availability checker. Users enter a second-level domain label, choose TLD groups, and the app checks each fully-qualified domain in a Web Worker using DNS over HTTPS providers.

The app intentionally avoids registrar/WHOIS lookups in the normal flow. Results are inferred from recursive DNS responses, so `available` means "DNS strongly suggests availability" rather than a registry-authoritative answer.

The site is static: Nitro's `static` preset writes `.output/public`, and Cloudflare serves those files without a Worker script. `~` points to `app/`.

## Key Files

- `app/pages/index.vue`: the page layout; it connects the session below to the components.
- `app/composables/useSearchSession.ts`: one search from form to results. The visitor, links and agents all change it through the same functions (`run`, `rerun`, `stop`, `openLink`).
- `app/composables/useSearchForm.ts`: the name and the endings, with their validation.
- `app/composables/useResultView.ts`: filter, order and groups of the results.
- `app/composables/useRegistryLookups.ts`: registry support, the visitor's consent, and the lookups.
- `app/composables/useSearchLink.ts`: keeps the address bar and the search in step.
- `app/composables/useWebMcp.ts`: registers both sets of agent tools and decides what an agent may not do.
- `app/components/SearchForm.vue`, `EndingsPicker.vue`: the form and the list of endings.
- `app/components/EndingsBoard.vue`: the stamps, a preview before a check and a list to pick from after it.
- `app/components/ResultLists.vue`, `ResultRow.vue`: the three lists, and one row with its actions and evidence.
- `app/components/RegistryConsent.vue`: the question before a registry is contacted.
- `app/layouts/default.vue`: global styles, the one shared tooltip and the messages (toasts).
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
- `app/utils/urlState.ts`: the search link format (`#name=…&tlds=…`), read and written by `useSearchLink.ts`.
- `app/utils/webmcp.ts`: WebMCP tools (`check_domains`, `get_results`, `verify_with_registry`) registered on `document.modelContext` (Chrome, behind `chrome://flags/#enable-webmcp-testing`) with `navigator.modelContext` as a fallback; they drive the page through a host object in `useWebMcp.ts`.
- `public/llms.txt`: the agent guide for links, WebMCP tools and `data-*` attributes; keep it in step with `urlState.ts`, `webmcp.ts` and the labels of the controls.

## Controls and Agents

Every control is a [UI SDK](https://ui-sdk.dev) component (`@ui-sdk/vue`, imported by its Nuxt module). It is a beta, so both packages are pinned to one exact version; read `node_modules/@ui-sdk/vue/docs/` for that version, not the website. The components have no styles of their own. They carry `data-slot` and state attributes such as `data-open` and `data-pressed`.

The library also gives agents the tools `snapshot`, `act` and `query`, which find controls by label. So a label is an interface:

- Use a UI SDK component for each new control, not a bare `<button>`, or agents cannot see it.
- Give each control its own words. `check` must match one control only, and a control in a row carries the domain (`Save lumen.io`). Keep a label the same when its state changes.
- Return the promise from a button's `@click`, so that an agent's press waits for the result.
- Mark what only the visitor may decide with `data-agent-confirm="what it does"`. Links that leave the site get `data-agent-hidden`.
- Labels listed in `public/llms.txt` are public. Update that file when one changes.
- Scoped styles do not reach a part that the library moves or wraps: the endings list as a sheet, or the items of a segmented control. Use `:deep()`, `:global()` or an unscoped block there.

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

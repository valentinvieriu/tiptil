# Tiptil Agent Guide

## App Overview

Tiptil (tiptil.app) is a Nuxt 4 domain availability checker. Users enter a second-level domain label and choose endings, and the app checks each fully-qualified domain in a Web Worker using DNS over HTTPS providers. Every name of the visit is a row on one sheet, and every ending a column. Visitors can connect their own AI model (Ollama) in the settings; then a description gives name suggestions on the same sheet.

The app intentionally avoids registrar/WHOIS lookups in the normal flow. Results are inferred from recursive DNS responses, so `available` means "DNS strongly suggests availability" rather than a registry-authoritative answer.

The site is static: Nitro's `static` preset writes `.output/public`, and Cloudflare serves those files without a Worker script. `~` points to `app/`.

## Key Files

- `app/pages/index.vue`: the page layout; it connects the session below to the components.
- `app/composables/useSearchSession.ts`: the page's state: the last search that links and `get_results` describe (`searched`), the open row (`openName`) and the domain it shows (`selected`), and the way back after each removal. The visitor, links, agents and the AI model all change it through the same functions (`run`, `toggleName`, `showDomain`, `rerun`, `removeName`, `startOver`, `stop`, `openLink`).
- `app/composables/useNameChecks.ts`: every answer on the page by domain, which ones are pending, and the checks and registry lookups that bring them. A new check keeps a registry answer that is still recent.
- `app/composables/useNameSheet.ts`: the rows, in blocks (one searched name, or names that came together), the columns, `checkListed` and `compare`.
- `app/composables/useNaming.ts`: one request to the AI model at a time, and what happens when it fails. A block keeps the thoughts of its earlier requests.
- `app/composables/useSearchForm.ts`: the field and the endings, with their validation. `submit` gives a name, a list or a phrase.
- `app/composables/useSettings.ts`: the consent to registry lookups and the AI model, kept on the device.
- `app/composables/useShortlist.ts`: saved domains and recent names, kept on the device.
- `app/composables/useRegistryLookups.ts`: the visitor's consent, and the lookups.
- `app/composables/useSearchLink.ts`: keeps the address bar and the last search in step. Each search is a step in the browser's history.
- `app/utils/sheetMemory.ts`: keeps the sheet in `sessionStorage`, so it lasts as long as the tab. Change the number in its key when old data can no longer be read.
- `app/composables/useWebMcp.ts`: registers both sets of agent tools and decides what an agent may not do.
- `app/assistant/agent.ts`, `tools.ts`: the AI SDK agent that works for one request, its instructions, and its tools (the WebMCP tools, with text by strangers taken out). Loaded with the first request; keep it out of the page's own files.
- `app/components/SearchField.vue`: the field with its button.
- `app/components/NameSheet.vue`, `NameRow.vue`, `NameStamp.vue`: the sheet, one name, one domain. `SheetPreview.vue` is the empty sheet, and `MarkLegend.vue` the key under it.
- `app/components/SuggestedNames.vue`: a block of names, with what the AI model thinks and says.
- `app/components/NameDetails.vue`, `DomainDetails.vue`, `CheckNotices.vue`: the box under the open row: one domain in full with its actions, the endings without a column, and what went wrong.
- `app/utils/panel.ts`, `app/components/SidePanel.vue`, `PanelBody.vue`: the one panel over the page for choices and explanations, never for results. A new view needs a name in `panel.ts`, and a title and a component in `PanelBody.vue`. Views: `EndingsPicker.vue`, `SavedList.vue`, `HowItWorks.vue`, `SettingsForm.vue` with `AssistantSettings.vue`, and what the AI model thought.
- `app/components/WhyTrust.vue`: the short explanation on the empty page.
- `app/components/RegistryConsent.vue`: the question before a registry is contacted: after each search, only this time, or not now.
- `app/assets/tokens.css`: every raw colour, and the shared roles (`--ds-*`). `app/assets/shared.css`: base styles and the classes that components share.
- `scripts/design-tokens.ts`: `npm run tokens <word>` finds a token.
- `app/utils/colorScheme.ts`: the theme. It follows the system until the visitor chooses. A role in `tokens.css` holds both colours as a `light-dark()` pair.
- `app/layouts/default.vue`: the one shared tooltip and the messages (toasts).
- `app/composables/domain/checkInWorker.ts`: starts a worker for one check and passes its results on.
- `app/composables/domainCheck.worker.ts`: batch processing, concurrency limiting, per-domain worker progress.
- `app/composables/domain/checker.ts`: decides what to ask, and in which order.
- `app/composables/domain/analysis/interpretation.ts`: pure rules that turn DNS answers into a status (`decideStatus`).
- `app/composables/domain/analysis/forSale.ts`: reads the owner's `_for-sale` TXT record (RFC 10023) as untrusted text.
- `app/composables/domain/analysis/parking.ts`: suffix-matched parking nameservers.
- `app/composables/domain/dns.ts`: DoH querying, retries, error classification.
- `app/composables/domain/rdap.ts`: which registry offers a lookup (`getRegistryServer`, without a request), IANA bootstrap, RDAP lookup, reserved names, registration phase, retry eligibility.
- `app/config/registryServers.ts`: the RDAP servers of the endings that tiptil checks. `npm run registries` writes it from the list of IANA; do not edit it by hand.
- `app/composables/domain/cache.ts`: the per-domain result cache.
- `app/composables/domain/tld.ts`: longest-suffix match, and the ending that a registry really sells (`.br` → `.com.br`).
- `app/composables/domain/types.ts`: the contract between the engine and the page.
- `app/utils/DohResolver.ts`: low-level DoH resolver wrapper.
- `app/utils/registryQueue.ts`: asks each registry server one question at a time and stops after a failure.
- `app/utils/resultPresentation.ts`, `app/utils/resultGroups.ts`: every word and group the page shows for a result.
- `app/config/appConfig.ts`: provider URLs, timeout/retry settings, third-level-only ccTLDs, extra RDAP servers.
- `app/utils/tlds.ts`: TLD groups and registrar-link support list.
- `app/utils/urlState.ts`: the search link format (`#name=…&tlds=…`, `#names=…`), read and written by `useSearchLink.ts`.
- `app/utils/domainInput.ts`: what somebody typed: the name in an address (`shop.lumen.co.uk` → `lumen`), a list, or a phrase.
- `app/utils/ollama.ts`: lists the models of an Ollama and explains what is wrong when it does not answer.
- `app/utils/webmcp.ts`: WebMCP tools (`check_domains`, `compare_names`, `get_results`, `verify_with_registry`, `save_domains`) registered on `document.modelContext` (Chrome, behind `chrome://flags/#enable-webmcp-testing`) with `navigator.modelContext` as a fallback; they drive the page through a host object in `useWebMcp.ts`.
- `public/llms.txt`: the agent guide for links, WebMCP tools and `data-*` attributes; keep it in step with `urlState.ts`, `webmcp.ts` and the labels of the controls.

## Controls and Agents

Every control is a [UI SDK](https://ui-sdk.dev) component (`@ui-sdk/vue`, imported by its Nuxt module). It is a beta, so both packages are pinned to one exact version; read `node_modules/@ui-sdk/vue/docs/` for that version, not the website. The components have no styles of their own. They carry `data-slot` and state attributes such as `data-open` and `data-pressed`.

The library also gives agents the tools `snapshot`, `act` and `query`, which find controls by label. So a label is an interface:

- Use a UI SDK component for each new control and popup, and only style it. Look for one in the docs before you write your own. Agents cannot see a bare `<button>`.
- Give each control its own words. `check` must match one control only, and a control in a row carries the domain (`Save lumen.io`). So a second button that asks DNS says "look up", not "check". Keep a label the same when its state changes.
- Return the promise from a button's `@click`, so that an agent's press waits for the result.
- Mark what only the visitor may decide with `data-agent-confirm="what it does"`. Links that leave the site get `data-agent-hidden`.
- Labels listed in `public/llms.txt` are public. Update that file when one changes.
- Scoped styles do not reach a part that the library moves or wraps, such as the items of a segmented control. Use `:deep()`, `:global()` or an unscoped block there.

## Styles

[DESIGN.md](./DESIGN.md) is the design brief: read [Interaction principles](./DESIGN.md#interaction-principles) before a new view, and [Choose by purpose](./DESIGN.md#choose-by-purpose) before a new style.

- Find a value with `npm run tokens <word>`. Use `--ds-*` roles in components. The palette (`--tt-*`) and raw colours stay in `tokens.css`; `tests/design-tokens.test.ts` checks this.
- Use a shared class (`.tt-btn`, `.tt-link`, `.tt-input`, `.tt-segments`, …) before you write a new rule. When a second component needs the same rule, move it to `shared.css`.
- A size or a drawing that only one component needs stays in that component.
- Use plain CSS. `shared.css` starts with a small reset, so an element has no margin, border or size of its own.
- When you change a role, a class or a pattern, change `DESIGN.md` in the same commit. Do not copy values into it.

## Current Availability Procedure

1. The UI expands a base label plus selected TLDs into full domains; results cached per domain (definitive statuses only, 5 min) are reused and only the rest go to the worker. Many names at once are checked with up to 6 endings first, and only names with a free one get the rest. "check again" with the same names asks DNS about everything once more.
2. `useNameChecks` starts `domainCheck.worker.ts` and receives incremental progress/results. The worker checks 25 domains at a time.
3. Ask the first resolver (Cloudflare) for NS. Nameservers for exactly this name mean `registered`; most taken names need only this one query.
4. Anything else goes to the second resolver (Google) as a DS query. The registry's own zone answers DS, so a registered name with broken nameservers cannot look free. An unclear answer (SERVFAIL, timeout) leads to the question that a resolver has not had yet.
5. An empty NOERROR counts as proof that the name exists only after a random name under the same ending got NXDOMAIN. Each ending is tested once per run. On a wildcard ending (`.ph`), `available` needs no delegation at both resolvers and the same address as a random name.
6. `decideStatus` applies the rules in order: any proof of existence → `registered`; NXDOMAIN from two different resolvers and no hint of existence → `available`; the rest → `indeterminate`, with `unsureReason` `no-answer` (another try can help) or `cannot-tell` (it cannot).
7. Second-level names under registries that only sell third-level names (`THIRD_LEVEL_ONLY_TLDS`) are never `available`. The page offers and checks the sold ending (`com.br`) instead.
8. A `registered` name with working nameservers gets one more query for its `_for-sale` record. A missing answer changes nothing.
9. RDAP is opt-in, for `available` and `indeterminate` rows. Once the visitor agreed (in the question or the settings), `useSearchSession` asks by itself about the first `MAX_AUTO_REGISTRY_LOOKUPS` such domains of each name that is searched or opened. "Only this time" is a consent for the domains in the question and is not stored. Before a consent nothing goes to IANA either. The button for all registries leaves out domains for which a DNS service was silent: DNS gets another try first. "Not found" confirms a free name or marks it `reserved` when the registry says it does not sell it. "Found" makes it `registered`, with a phase when it is expiring or on hold. A failed lookup never changes the DNS status, is not cached and can be retried.

Important limitation: recursive DNS cannot prove registry availability. NXDOMAIN is a strong signal, but expired, reserved, premium-priced, blocked, switched-off and registry-policy cases need RDAP or a registrar. DNS cannot show a premium price at all.

## Development Commands

- Install: `npm install` (Node 22.12 or newer; `.nvmrc` pins the version)
- Dev server: `npm run dev`
- Format, lint and type check: `npm run check` (`npx vp check --fix` repairs formatting)
- Type check with Vue templates: `npm run typecheck`
- Find a design token: `npm run tokens <word>`
- Renew the list of registries that offer a lookup: `npm run registries` (one request to IANA)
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
- The AI model never decides what is free. It gets the same tools as an agent, cannot give consent, and gets no text written by a domain owner or a registry.
- With AI off, the page must work in full and not advertise AI.
- Ask registries sparingly, also in tests: one company often runs one RDAP server for many endings and can block an address for a day.
- Keep provider-specific behavior centralized in `app/config/appConfig.ts` or `app/composables/domain/dns.ts`.

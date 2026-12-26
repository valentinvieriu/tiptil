# tiptil: design brief

## Design direction

**A catalog printed on grey newsprint and read with a pen.** Every name is a row, every ending is a column, and where they meet there is a stamp. Answers come back as hand marks on the print: a ballpoint loop circles what is free, a graphite strike crosses out what is taken, a question mark sits on what is unsure.

The page is discreet. It does its work quietly, says in plain words what an answer is worth, and leaves the room to the names. See [PRODUCT.md](./PRODUCT.md) for the audience, the promises and the words.

It must never look like:

- **A domain shop:** bright banners, green ticks, "BUY NOW", upsells.
- **A hacker terminal:** green on black, or an interface set in mono.
- **A SaaS template:** purple gradients, glass, cards that float.
- **A chat:** the AI model gives rows on the sheet. No bubbles, avatars or sparkles.

## Interaction principles

- **The page stays put.** Nothing that opens may move what the visitor just pressed. Results open below it. Choices open in the side panel over the page.
- **Nothing covers the answers.** What tiptil knows about a domain stands on the page, under its row, where the marks stay in view.
- **One sheet, one field.** A name, a list, a description, a saved name and a suggestion all use the same field and the same rows. Do not add a second place for results.
- **One panel for choices and explanations.** Settings, the endings, the saved names, how tiptil checks: each is a view of [the side panel](#the-side-panel), not a page or a popup.
- **Every removal has a way back.** Remove at once, without a question, and offer "Undo".
- **One press, one Tab stop.** A row of marks is a toolbar: Tab goes to the next row, and the arrow keys go along it. When a pressed control disappears, move the focus to what took its place.
- **Ask once.** After the visitor has agreed to something, do it. Do not make them press again for each result.
- **An empty thing takes no space.** Saved names appear when there are some. With AI switched off, the search previews the names it will send to DNS and leaves setup in Settings.
- **Never overstate.** "Free" is "likely free" until the registry confirms it, and "none free" needs an answer for every ending. Show facts, never a score.

| What the visitor chose | How long it lasts |
| --- | --- |
| Theme, endings, settings, saved names | On this device, until they change it |
| The last search | In the address (`#name=`, `#names=`), so a link and Back show it again |
| The sheet with its answers | Until the tab closes, so a refresh or a visit to a shop loses nothing |
| The order of the rows, the open panel | Until the page is loaded again |
| "Only this time" for the registry | For the domains in the question; never stored |

## Look and feel

- Grey paper with a visible grain, soft black ink, near-square boxes. Flat: no shadows, glow or blur.
- **The hand is blue.** Blue is a mark made by a hand: the pen that answers, and the visitor's caret, focus, selection and saves. Never structure or decoration.
- **The printer is red.** Red is structure: the rule under the masthead, the letters of the groups of endings. As text it means an error. It never says free or taken.
- **The pencil recedes.** Taken is graphite, halftone and pale ink, never a colour of its own.
- **Three voices.** Condensed capitals for what is scanned, normal width for sentences, mono only for domain names and technical text. Never set a sentence in capitals, and never track capitals wide.
- **A second line means pressed.** Hover, pressed and active draw a second line inside the box. A dashed line means unsure or a warning.
- **Only the pen moves.** Each stroke is drawn once, when the answer comes in. A mark that only changes its place is not drawn again. Popups fade in. Under `prefers-reduced-motion` nothing moves.
- **No decoration that looks like a control or a state.** A mark, a dot or a line on the sheet has a meaning, and the page says which.
- Fonts, icons and pictures ship with the app. Nothing comes from another server.

## Design system

Start with the task and look for a [UI SDK](https://ui-sdk.dev) component in `node_modules/@ui-sdk/vue/docs/`. It brings the behaviour, the keyboard and the state. Then style it: a shared class first, tokens for the rest. Use plain CSS in the component's `<style scoped>`.

### Find a value

Run `npm run tokens pen` to see the matching tokens with their line. Try `border`, `ink` or `gap`, or leave out the word for the full list.

1. [tokens.css](./app/assets/tokens.css) is the only file with raw colours. Its palette (`--tt-*`) is private. Components use the roles (`--ds-*`).
2. [shared.css](./app/assets/shared.css) has the base styles and the classes that components share.
3. A size, a padding or a drawing that only one component needs stays in that component. When a second component needs the same thing, make it a shared class or a token.

To add a colour, add a palette value for light and for dark, and one role that joins them with `light-dark()`.

### Choose by purpose

| Purpose | Use |
| --- | --- |
| Page, printed box, hovered item | `--ds-surface`, `--ds-surface-raised`, `--ds-surface-soft` |
| Main text, explanation, count or caption | `--ds-ink-1`, `--ds-ink-2`, `--ds-ink-3` |
| Free, chosen, saved | `--ds-pen` |
| Taken | `--ds-pencil` for the strike, `--ds-halftone` for the dots. Never for text: use `--ds-ink-3` |
| Structure in red, an error | `--ds-spot`, `--ds-danger` |
| Solid plate of ink (button, pressed box, hint) | `--ds-action-bg` with `--ds-action-text` |
| Line between rows, box, large box or main rule | `--ds-border-rule`, `--ds-border-control`, `--ds-border-panel` |
| Corner | `--ds-radius-stamp`, `--ds-radius-chip`, `--ds-radius-control`, `--ds-radius-note`, `--ds-radius-panel` |
| Label to field, neighbours, related groups, sections | `--ds-gap-field`, `--ds-gap-inline`, `--ds-gap-group`, `--ds-gap-section` |
| Note, body, lead, heading, page question | `--ds-text-sm`, `--ds-text-base`, `--ds-text-lg`, `--ds-text-3xl`, `--ds-text-hero` |
| Keyboard focus | `--ds-focus`; [shared.css](./app/assets/shared.css) sets the outline already |

### Shared classes

| Class | For |
| --- | --- |
| `.tt-display` | Headings: condensed black capitals |
| `.tt-caps` | Labels, small headings and state words |
| `.mono` | Domain names, endings, addresses, the technical log |
| `.tt-btn` | A boxed button. Add `.tt-btn-ink` for the main one, `.tt-btn-sm` for a small one |
| `.tt-link` | Every secondary action: an underlined caption |
| `.note-link` | A button within a sentence |
| `.tt-input` | A small text field or select |
| `.tt-segments` | A `SegmentedControl` |
| `.page-popup` | What opens over the page. Add `.page-dialog` for a question in the middle, with `.page-backdrop` behind it |

One decision has one `.tt-btn-ink`. Everything beside it is a `.tt-btn` or a `.tt-link`.

### Three widths

- **Under 1180px** the columns of the sheet no longer fit, and the stamps wrap below their name.
- **Under 1000px** the side panel becomes a drawer over a dimmed page.
- **Under 640px** it is a phone: one column, and a closed row shows only its first ending and the free ones.

Do not add a fourth without a reason that you write down here. Where the pointer is a finger (`pointer: coarse`), make controls 44px high; 40px is enough for chips.

## The sheet

A row is one name, a column is one ending. The first 18 endings keep a column; with more than 20, the rest share one column per group. The head sticks to the top of the window. With several names, pressing a column head puts the names that are free there on top.

Pressing a name or a mark opens the row. Below it, in one box, stand: one domain in full (the answer and the next step on the left, what tiptil asked on the right), the endings without a column of their own, and what the name needs next. A supported domain typed in full opens on that domain. A bare name opens on the best result, with a free ending first.

A partial row says how many endings have answers. A notice above a list counts all combinations, including folded endings. It offers to finish the missing checks or retry a failed search. Removing a name and undoing a removal update the field only while the visitor has no new draft.

| Mark | Meaning |
| --- | --- |
| Blue loop, two loops | Likely free, confirmed by the registry |
| Blue loop, filled in | Saved |
| Dashed box with a "?" | Unsure |
| Pencil strike | Taken. The ending is left out below a column head |
| Strike with a blue tag, `$` or clock | Parked, for sale, expiring: it can still come to you |
| Crossed out twice | Reserved by the registry |
| Pale ink | Waiting for DNS |
| Dot | Not checked. Without a column heading, the ending appears above the dot |

The key under the sheet explains the marks that are on it, and only those. The same domain always gets the same loop.

The line at the side of a group of names says how far the group goes. Its heading says what the names have in common, such as "Names like lumen".

Names from the AI model are ordinary rows below a heading with the description, each with a few words on why it fits. While the model works, a strip shows its thoughts and "stop". It follows the newest line until the visitor scrolls back to read. Then one or two sentences name its favourite, and "what it thought" keeps the thoughts of every request. Sorting leaves progress and Stop in view. The order stays in effect until the visitor clears it or removes the column. A follow-up answer names its request.

The search explains which words will go to public DNS. If the model cannot answer a description, the visitor can retry, open Settings or explicitly look up the previewed names.

## The side panel

Ollama setup explains site access before Connect. Commands use the current site address and wrap beside their copy buttons. A new address stays separate from the active model until discovery finds a compatible model there. Show the outcome in view, including on a phone.

One panel ([SidePanel.vue](./app/components/SidePanel.vue)) lies over the right side of the page. A view is a name in [panel.ts](./app/utils/panel.ts), and a title and a component in [PanelBody.vue](./app/components/PanelBody.vue).

- **Wide:** the page is not dimmed and stays in use, so an ending can be added while the sheet shows it.
- **Small:** a drawer over a dimmed page, from the right, or from the bottom on a phone.
- **Closing:** the X, Escape, a press on empty page, or the same control again. Escape works wherever the focus is. Focus returns to the control that opened it.
- **Exception:** the question before a registry is asked is a dialog in the middle, because nothing can go on without an answer.

## Review every new view

1. Use it with the keyboard only. Focus must be visible, and must return after closing.
2. Look at it in light and dark, at 1440, 1100 and 390px, with a long name and with many endings.
3. Reload it, open its link in a new tab, and try it with AI off.
4. Run `npm test`. [design-tokens.test.ts](./tests/design-tokens.test.ts) fails on a raw colour, an unknown or unused token, or a name in this brief that does not exist.

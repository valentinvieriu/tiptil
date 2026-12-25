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

- **The page stays put.** Nothing that opens may move what the visitor just pressed. Details open below it, or in the side panel over the page.
- **One sheet, one field.** A name, a description, a saved name and a suggestion all use the same field and the same rows. Do not add a second place for results.
- **One panel for details and choices.** Settings, the endings, the reason for a mark, the explanation: each is a view of [the side panel](#the-side-panel), not a page or a popup.
- **Ask once.** After the visitor has agreed to something, do it. Do not make them press again for each result.
- **An empty thing takes no space.** Saved names appear when there are some. AI is not mentioned to someone who has it switched off, except when they type a description.
- **Never overstate.** "Free" is "likely free" until the registry confirms it. Show facts, never a score.

| What the visitor chose | How long it lasts |
| --- | --- |
| Theme, endings, panel width, settings, saved names | On this device, until they change it |
| The search | In the address (`#name=`), so a link, a refresh and Back show it again |
| Filter, open rows, the open panel | Until the page is loaded again |
| "Only this time" for the registry | For the domains in the question; never stored |

## Look and feel

- Grey paper with a visible grain, soft black ink, near-square boxes. Flat: no shadows, glow or blur.
- **The hand is blue.** Blue is a mark made by a hand: the pen that answers, and the visitor's caret, focus, selection and saves. Never structure or decoration.
- **The printer is red.** Red is structure: the rule under the masthead, the letters of the groups of endings. As text it means an error. It never says free or taken.
- **The pencil recedes.** Taken is graphite, halftone and pale ink, never a colour of its own.
- **Three voices.** Condensed capitals for what is scanned, normal width for sentences, mono only for domain names and technical text. Never set a sentence in capitals, and never track capitals wide.
- **A second line means pressed.** Hover, pressed and active draw a second line inside the box. A dashed line means unsure or a warning.
- **Only the pen moves.** Each stroke is drawn once. Popups fade in. Under `prefers-reduced-motion` nothing moves.
- The guide holes at the ends of a row are a hint of a punched card. Do not add more of it.
- Fonts, icons and pictures ship with the app. Nothing comes from another server.

## Design system

Start with the task and look for a [UI SDK](https://ui-sdk.dev) component in `node_modules/@ui-sdk/vue/docs/`. It brings the behaviour, the keyboard and the state. Then style it: a shared class first, tokens for the rest. Use plain CSS in the component's `<style scoped>`, no Tailwind utilities.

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
| Free, chosen, saved | `--ds-pen`, and `--ds-pen-soft` for a row that the page points at |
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

A row is one name, a column is one ending. The first 18 endings keep a column; with more than 20, the rest share one column per group. The head sticks to the top of the window. Pressing a name opens its lists below it: free, unsure, taken (closed).

| Mark | Meaning |
| --- | --- |
| Blue loop, two loops | Likely free, confirmed by the registry |
| Blue loop, filled in | Saved |
| Dashed box with a "?" | Unsure |
| Pencil strike | Taken. The ending is left out below a column head |
| Strike with a blue tag, `$` or clock | Parked, for sale, expiring: it can still come to you |
| Crossed out twice | Reserved by the registry |
| Pale ink, a dot | Not answered yet, not asked |

Pressing a mark opens its reason in the side panel. The same domain always gets the same loop.

Names from the AI model are ordinary rows below a heading with the description, each with a few words on why it fits. While the model works, a strip shows its latest thoughts and "stop". Then one or two sentences name its favourite.

## The side panel

One panel ([SidePanel.vue](./app/components/SidePanel.vue)) lies over the right side of the page. A view is a name in [panel.ts](./app/utils/panel.ts), and a title and a component in [PanelBody.vue](./app/components/PanelBody.vue).

- **Wide:** the page is not dimmed and stays in use, so one mark after another can be pressed. The edge has a grip to change the width, and the device remembers it.
- **Small:** a drawer over a dimmed page, from the right, or from the bottom on a phone.
- **Closing:** the X, Escape, a press on empty page, or the same control again. Focus returns to the control that opened it.
- **Exception:** the question before a registry is asked is a dialog in the middle, because nothing can go on without an answer.

## Review every new view

1. Use it with the keyboard only. Focus must be visible, and must return after closing.
2. Look at it in light and dark, at 1440, 1100 and 390px, with a long name and with many endings.
3. Reload it, open its link in a new tab, and try it with AI off.
4. Run `npm test`. [design-tokens.test.ts](./tests/design-tokens.test.ts) fails on a raw colour, an unknown or unused token, or a name in this brief that does not exist.

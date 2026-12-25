---
name: tiptil
description: Every ending of a name, printed like a catalog and marked in pen.
colors:
  newsprint: "#e5e1d7"
  stamp-stock: "#eeebe4"
  pulp-shade: "#d8d3c7"
  press-black: "#1b1a18"
  soft-ink: "#4c4843"
  worn-ink: "#635e56"
  pencil-hairline: "#b9b4a9"
  halftone-dot: "rgb(27 26 24 / 0.17)"
  printers-red: "#c02f2a"
  printers-red-type: "#a82824"
  knockout-paper: "#f3efe6"
  ballpoint-blue: "#2b3f9e"
  ballpoint-wash: "rgb(43 63 158 / 0.08)"
  graphite: "#7b766d"
  night-newsprint: "#1a1917"
  night-stamp-stock: "#22211e"
  night-pulp-shade: "#131210"
  night-press-ink: "#e4dfd3"
  night-soft-ink: "#bdb7ab"
  night-worn-ink: "#948e83"
  night-pencil-hairline: "#4a463f"
  night-halftone-dot: "rgb(228 223 211 / 0.13)"
  night-printers-red: "#e0584d"
  night-printers-red-type: "#ea7a70"
  night-knockout: "#1a1917"
  gel-pen-blue: "#9aabff"
  gel-pen-wash: "rgb(154 171 255 / 0.1)"
  night-graphite: "#8a847a"
typography:
  display:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "clamp(3.1rem, 5vw, 5.3rem)"
    fontWeight: 850
    lineHeight: 0.86
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 62"
  headline:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "1.9rem"
    fontWeight: 850
    lineHeight: 0.9
    fontVariation: "'wdth' 62"
  title:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "0.02em"
    fontVariation: "'wdth' 75"
  lede:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.02rem"
    fontWeight: 400
    lineHeight: 1.55
    fontVariation: "'wdth' 94"
  body:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    fontVariation: "'wdth' 94"
  label:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.02em"
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 75"
  stamp:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "calc(var(--fit) * 1cqi)"
    fontWeight: 800
    lineHeight: 1
    fontVariation: "'wdth' 62"
  name:
    fontFamily: "Red Hat Mono Variable, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "1.3rem"
    fontWeight: 400
    lineHeight: 1.2
  wordmark:
    fontFamily: "Archivo Variable, Arial Narrow, Roboto Condensed, sans-serif"
    fontSize: "3.6rem"
    fontWeight: 900
    lineHeight: 0.8
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 62"
rounded:
  stamp: "3px"
  chip: "4px"
  control: "6px"
  note: "8px"
  panel: "10px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "14px"
  lg: "22px"
  xl: "30px"
  section: "46px"
components:
  button-ink:
    backgroundColor: "{colors.press-black}"
    textColor: "{colors.newsprint}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "52px"
  button-ink-sm:
    backgroundColor: "{colors.press-black}"
    textColor: "{colors.newsprint}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  button-box:
    backgroundColor: "transparent"
    textColor: "{colors.press-black}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "44px"
  button-box-sm:
    backgroundColor: "transparent"
    textColor: "{colors.press-black}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  caption-link:
    backgroundColor: "transparent"
    textColor: "{colors.press-black}"
    typography: "{typography.label}"
    padding: "0 1px"
    height: "32px"
  search-field:
    backgroundColor: "{colors.stamp-stock}"
    textColor: "{colors.press-black}"
    typography: "{typography.name}"
    rounded: "{rounded.control}"
    padding: "0 52px 0 46px"
    height: "58px"
  ending-chip:
    backgroundColor: "transparent"
    textColor: "{colors.soft-ink}"
    rounded: "{rounded.chip}"
    padding: "0 9px"
    height: "30px"
  ending-chip-selected:
    backgroundColor: "{colors.press-black}"
    textColor: "{colors.newsprint}"
  stamp:
    backgroundColor: "{colors.stamp-stock}"
    textColor: "{colors.press-black}"
    typography: "{typography.stamp}"
    rounded: "{rounded.stamp}"
  stamp-taken:
    backgroundColor: "{colors.newsprint}"
    textColor: "{colors.worn-ink}"
    typography: "{typography.stamp}"
    rounded: "{rounded.stamp}"
  panel:
    backgroundColor: "transparent"
    textColor: "{colors.soft-ink}"
    rounded: "{rounded.panel}"
    padding: "14px 16px 16px"
  notice:
    backgroundColor: "{colors.stamp-stock}"
    textColor: "{colors.soft-ink}"
    rounded: "{rounded.note}"
    padding: "10px 14px"
  consent:
    backgroundColor: "{colors.stamp-stock}"
    textColor: "{colors.soft-ink}"
    rounded: "{rounded.panel}"
    padding: "22px 24px"
  side-panel:
    backgroundColor: "{colors.stamp-stock}"
    textColor: "{colors.press-black}"
    padding: "20px 22px 32px"
    width: "450px"
  saved-count:
    backgroundColor: "{colors.ballpoint-blue}"
    textColor: "{colors.newsprint}"
    rounded: "{rounded.stamp}"
    height: "18px"
---

# Design System: tiptil

## Overview

**Creative North Star: "The Marked-Up Catalog"**

Tiptil is a catalog printed on grey newsprint and read with a pen. Everything is on one sheet: each name is a row, each ending is a column, and where they meet there is a stamp. Answers come back as hand marks on that print. A ballpoint loop circles what is free. A graphite strike crosses out what is taken. A question mark sits on what is unsure. Everything else is soft black ink, 2px rules and one red spot colour, used the way a cheap two-colour print job would use it.

The mood is **discreet**. The page stays quiet because the paper is grey, not white, the ink is soft, and the only saturated colours are a small red for the printer's structure and a single ballpoint blue for marks. It does not whisper in italic serif or lowercase phrases. The voice is plain condensed caps at small sizes, and the one loud element is the page question. The sheet is dense like a printed listing, and everything around it has room. Faint guide holes at both ends of a row remind of a loom card or a punched card. They are a hint, not a theme.

There are two editions: light "newsprint", and the same catalog printed on ink-soaked charcoal stock, with pale ink, a lighter red and gel-pen blue. The page follows the visitor's system until they choose one in the settings. The look rejects three things the user named: a registrar storefront (bright banners, green success ticks, BUY NOW urgency, cart upsells), the hacker-terminal cliché (green-on-black, an interface set entirely in mono), and generic SaaS gradients (purple-blue heroes, glassmorphism, stock dashboard chrome).

**Key Characteristics:**
- Grey newsprint with visible paper grain; soft black ink; flat, with no structural shadows.
- Three colours of meaning: ink prints, red structures, ballpoint blue marks by hand. Graphite crosses out.
- One family in two widths: condensed black caps for display, codes and labels; near-normal width for reading. Mono only for domain names.
- 2px ink borders and near-square corners (3 to 10px). A second line inside a box means pressed or active.
- Motion is pen strokes only, each drawn once. Under reduced motion nothing moves.

## Colors

A low-chroma warm-grey paper-and-ink ramp carries the whole page; red and ballpoint blue are spent like a second and third plate, each with one job.

### Primary
- **Ballpoint Blue** (`ballpoint-blue`; dark edition `gel-pen-blue`): the hand. It draws the loops around free stamps, the double loop on confirmed ones, the ? on unsure ones, the $ on names for sale, the small clock on expiring ones, the price tag on parked ones, the rings that dot the i's of the wordmark. It also colours what the pen has marked in text: the ending of a free name, the "likely free" state word, the free count, the filled save star, a saved stamp, the saved count box, the text caret, the selection and the focus ring. **Ballpoint Wash** (`ballpoint-wash`) tints a result row for a moment when you arrive at it from its stamp.

### Secondary
- **Printer's Red** (`printers-red`; dark edition `night-printers-red`): the spot colour. It draws the 2px rule under the masthead and above the explanation on the first page, and the letter boxes (A, B, C) in the list of endings.
- **Red for Type** (`printers-red-type`; dark edition `night-printers-red-type`): Printer's Red darkened (or lightened at night) so small type passes contrast. It is used for the group letters and, as the one functional exception, for errors: the invalid field border and note, the danger notice and the "registered" fact.

### Tertiary
- **Graphite** (`graphite`; dark edition `night-graphite`): the pencil that crosses out taken names. It draws the strikes and their thin lifted tails over taken stamps, the line-through on taken endings, and the shadow inside a guide hole. It is never used for text.

### Neutral
- **Newsprint** (`newsprint`; dark edition `night-newsprint`): the page, under a fractal-noise grain. It is also the `theme-color`.
- **Stamp Stock** (`stamp-stock`): lighter paper inside anything printed as a box: stamps, the search field, the details under an open row, notices, the consent question and the side panel.
- **Pulp Shade** (`pulp-shade`): the darker stock under a hovered item.
- **Press Black** (`press-black`; dark edition `night-press-ink`): text, every border and rule, and the fill of the one solid button.
- **Soft Ink** (`soft-ink`): the lede, notes, explanations and the shared label part of a domain name.
- **Worn Ink** (`worn-ink`): counts, pending stamps and taken stamp type. It still passes 4.5:1 on both papers.
- **Pencil Hairline** (`pencil-hairline`): 1px dividers between rows of the sheet, results and parts of the side panel, and the guide holes.
- **Halftone Dot** (`halftone-dot`): the 4px dot screen printed on taken stamps.

Every colour has a `night-*` twin. In the code, one token holds both as a `light-dark()` pair. Give both when you add a token.

### Named Rules
**The Hand Is Blue Rule.** Ballpoint blue means a mark made by a hand: tiptil's pen answering, or the visitor's own caret, selection, focus and saves. Never use it for structure, headings or decoration.

**The Spot Colour Rule.** Printer's Red is the printer's structure: group letters, the masthead rule and the rule above the explanation. Its type-weight twin also marks errors. It never marks a result as free or taken.

**The Pencil Recedes Rule.** Taken is shown by graphite strikes, halftone and Worn Ink, so it steps back. Taken never gets a colour of its own.

## Typography

**Display Font:** Archivo Variable at width 62 (with Arial Narrow, Roboto Condensed)
**Body Font:** Archivo Variable at width 94 (with ui-sans-serif, system-ui)
**Label/Mono Font:** Archivo Variable at width 75 for labels; Red Hat Mono Variable for domain names (with ui-monospace, SF Mono, Menlo)

**Character:** One grotesque family set at different widths gives the catalog both of its voices: condensed black caps for what is printed big (the page question, headings, stamp endings, codes) and a near-normal width for plain reading. Red Hat Mono appears only where a domain name appears, so names line up as exact strings. Both families are bundled with the app and never fetched from a font CDN.

### Hierarchy
- **Display** (850, `clamp(3.3rem, 7.6vw, 7.2rem)`, line-height 0.88, uppercase): the page question "Is your name still free?". Only the first page shows it; after a search the room belongs to the sheet.
- **Headline** (850, 1.45 to 2.2rem, line-height 0.9, uppercase): the reasons on the first page (2.2rem), "Most are taken." (2.1rem), the title of the side panel (1.9rem) and the consent question (1.45rem). The title of the explanation is larger (`clamp(2.9rem, 6.4vw, 6.1rem)`).
- **Title** (700, width 75, 0.9 to 1.07rem, uppercase, 0.02em): headings in the side panel and of the lists.
- **Lede** (400, width 94, 1.13rem, line-height 1.55, max 60ch): the reasons on the first page, in Soft Ink.
- **Body** (400, width 94, 15px, line-height 1.5): notes, explanations, consent and evidence text at 0.84 to 0.9rem, lines up to 62 to 70ch. `strong` is 650.
- **Label** (700, width 75, 0.72 to 0.86rem, uppercase, 0.02em, tabular figures): state words, the names of the marks, nav links, buttons, facts and counts.
- **Stamp** (800, width 62, 10 to 16px): the ending printed inside a stamp and at the head of its column. Long endings are set smaller, so each fits its column.
- **Name** (Red Hat Mono 400, 1.13 to 1.5rem, line-height 1.2): a name at the start of a row, a domain in a result row, and the search field. The label is Soft Ink; the ending is 600 in Press Black, or in Ballpoint Blue when free.
- **Wordmark** (900, width 62, line-height 0.8): "tiptil" in lowercase with dotless i's whose dots are hand-drawn ballpoint rings. 3.6rem in the masthead, 1.9rem in the imprint.

### Named Rules
**The Two Widths Rule.** Condensed caps are for print that is scanned (display, headings, codes, labels, buttons); near-normal width is for sentences. Never set a sentence in condensed caps, and never set a heading in italic or lowercase.

**The Never Tracked Wide Rule.** Caps labels stay at 0.02em letter-spacing. Quiet comes from small size and Soft Ink, not from wide tracking.

**The Mono Is for Names Rule.** Red Hat Mono is only for domain names, endings typed by the visitor and the technical log. The interface around them is never mono.

## Layout

The page is one column, `min(100% - 48px, 1392px)` wide (20px of gutter under 640px). The masthead is a strip closed by a 2px red rule: the wordmark at the left, "How it works" and "Settings" at the right.

**First page.** The page question, the search field with its button, and the sheet as a faint preview of what a check would fill. This is a complete first view. "Why trust a circle?" at its foot leads to three short reasons below it, one per row: DNS does the work, we never see it, the AI is your own.

**After a search.** The question and the reasons go. The search field stays at the top, and the sheet takes the rest.

**The sheet.** A name column of 300px, then one column per ending, at most 92px wide, with 8px between them. Its head (the number of endings, "choose endings", and the endings) sticks to the top of the window. A row is one name. With more than 20 endings, the first 18 keep a column, and the others share one column per group that says how many are free. Under 1180px the heads go and the stamps wrap below the name. On a phone, a closed row shows its first ending and the free ones.

**The open row.** Pressing a name opens its details right under its row, on Stamp Stock: free, then unsure, then taken (closed). Rows of results sit in columns of at least 430px. When most endings are taken, a 360px box at the right offers other names.

**The side panel.** Details and choices lie over the page at the right, from top to bottom of the window. The page never moves for it. See Components.

Saved names take no space until there are some. Then a switch "all names / saved 3" appears next to the search field.

The spacing rhythm is 6, 8, 14, 22, 30 and 46px.

**The Page Stays Put Rule.** Nothing that opens may move what the visitor just pressed. Details open below it, or in the side panel over the page.

## Elevation & Depth

Tiptil is flat, like print. No element casts a drop shadow. Depth comes from the paper itself: Stamp Stock is lighter than Newsprint for anything printed as a box, halftone is darker for what has receded, and the grain sits under everything. Ink borders do the rest. The only `box-shadow` values in the system are inset second lines and a highlight ring, and both draw lines, not depth.

### Shadow Vocabulary
- **Double Line** (`box-shadow: inset 0 0 0 2px var(--tt-paper), inset 0 0 0 3.5px var(--tt-ink)`): a second ink line inside a box. Marks a hovered or pressed button and the focused search field. Small controls use 1.5px and 2.5px.
- **Paper Line** (`box-shadow: inset 0 0 0 2px var(--tt-paper)`): the hover state of solid ink buttons, a paper line cut inside the fill.
- **Arrival Ring** (`box-shadow: 0 0 0 2px var(--tt-biro)` on a Ballpoint Wash): a result row that the page points at, for a moment.

### Named Rules
**The Double Line Rule.** A second line inside a box means pressed or active. Do not signal state with lift, glow or colour shift instead.

**The Flat Print Rule.** No structural drop shadows, no glows, no blur. If something needs to stand forward, print it on Stamp Stock with an ink border.

## Shapes

Everything is a printed box with near-square corners: 3px for stamps, count boxes, group letters and the numbered steps in How it works; 4px for ending chips and variations; 6px for buttons, the search field and filter inputs; 8px for notices and the details of an open row; 10px for the consent question and the top corners of the side panel on a phone. Nothing is a pill. Borders are ink: 2px for panels, primary controls and major rules, 1.5px for stamps, notices, chips and column rules, and 1px Pencil Hairline for row dividers. Line style carries state. A dashed border means unsure or a warning, and a single dot means that nobody asked yet. The only curved forms are the guide holes and what is hand-drawn: loops, rings, the ?, the $.

## Components

Controls are printed boxes and underlined captions, with one solid ink fill per decision.

### Buttons
- **Shape:** near-square (6px), 2px ink border, condensed caps at width 72 and weight 800.
- **Ink** (`button-ink`): the one solid fill, Press Black with Newsprint type. It is the check button ("check 18 endings", full width on phones), Register in the side panel, and "yes, after each search" in the consent question. Hover cuts a paper line inside the fill.
- **Box** (`button-box`, `button-box-sm`): a transparent box with an ink border. Used for "stop", "save", "only this time", and Register in a result row (small, with an outward arrow). Hover or pressed adds the Double Line.
- **Caption link** (`caption-link`): an underlined condensed caps label with a Worn Ink underline 4px below the baseline that darkens to Press Black on hover or when expanded. This is the default for everything secondary: "why?", "choose endings", "show all", "not now", "clear".
- **Hover / Focus:** 140ms ease on shadow, background and colour. Focus is a 2px Ballpoint Blue outline 3px out. Disabled drops to 45% opacity.

### Chips
- **Whole groups:** small box buttons ("all 18 popular") that fill with ink when every ending of the group is chosen.
- **Ending chips** (`ending-chip`): 32px mono chips (40px on touch screens) with a 1.2px Worn Ink border. When selected they fill with ink (`ending-chip-selected`).
- **Variation chips:** 36px mono boxes with an ink border that take the Double Line on hover. Recent names are plain underlined words.

### Cards / Containers
- **Corner Style:** 10px for the consent question, 8px for notices and the details of an open row.
- **Background:** Stamp Stock.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 2px Press Black over the page, 1.5px on it. Warnings are dashed; the danger notice turns its border and bold text Red for Type.
- **Internal Padding:** 14px × 18px for details, 10px × 14px for notices, 22px × 24px for the consent question.

### Inputs / Fields
- **Style:** the search field is a Stamp Stock box with a 2px ink border, 6px corners and mono type. It takes a name or a few words, and grows with a long text. A `/` key box sits on the right until you type, then an X. One note below it says what the button will do.
- **Focus:** the Double Line inside the field; keyboard focus adds the Ballpoint Blue outline.
- **Error:** the border and the note below turn Red for Type, and suggestions appear as mono words underlined in Ballpoint Blue.
- **Secondary fields** (result filter, picker filter): 36 to 38px, 1.5px ink border, 6px corners, focus with the blue outline 2px out.

### Side Panel
One panel for everything that would crowd the page: why a domain got its mark, the list of endings, the settings, how tiptil checks, and what the AI model thought. It is Stamp Stock with a 2px ink border on its open side, a head with a title and an X, and a body that scrolls by itself.

- **Wide screens** (1000px and more): it lies over the right side of the page. The page is not dimmed and stays in use, so the visitor can press one mark after another. The ink border carries a small grip to change the width, and the device remembers it. Escape, the X, a press on empty page, or a second press on the same control closes it.
- **Small screens:** a drawer over a dimmed page, from the right, or from the bottom on a phone, where it can be swiped away.
- **Why a domain got its mark:** the stamp and its verdict large, one paragraph of meaning, the next steps (Register in ink, save, ask the registry), the facts, and a collapsible mono log. It opens with what each resolver said ("Cloudflare: no such domain · Google: no such domain") and shows only facts that apply. It never shows a score, so nothing reads as an accuracy figure.

### Over the Page
- **Consent question:** a dialog in the middle of the page over a dimmed sheet, because nothing else can go on until it is answered. Three answers: "yes, after each search", "only this time", "not now".
- **Hints:** one small ink box with Newsprint type, 3px corners, shared by every control that needs a word of explanation. Never the only place for something important, since touch screens do not show it.
- **Messages:** a Stamp Stock box in the bottom right corner with a 2px ink border and 8px corners. "Remove all" acts at once and offers "undo" here for 10 seconds.

### Navigation
- **Masthead nav:** condensed caps links in Press Black, underlined only on hover. There are no pills or boxes.
- **Theme:** a segmented control in the settings: system, light, dark.
- **Saved count:** a small Ballpoint Blue box with Newsprint figures, because saving is a mark you make.
- **Segmented controls:** joined 34 to 44px boxes sharing their 1.5px borders, with outer corners of 6px. The pressed segment fills with ink.

### Stamp (signature)
Where a name meets an ending there is a stamp: 36px high, 1.5px ink border, Stamp Stock, the ending in condensed black type. As answers land, the pen draws over it, running past its edges like a real biro.

- **Free:** one of three hand-drawn loops (always the same for the same domain). **Confirmed:** a second loop.
- **Unsure and error:** a ? at the corner and a dashed border.
- **Taken:** a graphite strike with a thinner lifted tail, halftone and Worn Ink. Under a column head the ending is left out, so taken steps back.
- **Parked, for sale, expiring:** the strike and a blue mark, because these can still come to you: a price tag, a $, a small clock. **Reserved:** crossed out twice in graphite, with no blue.
- **Pending:** Worn Ink, no mark yet. **Not asked:** a single dot.
- **Saved:** filled in with the same pen.

Pressing a stamp opens the side panel with the reason for its mark, and the stamp keeps an ink outline 2px out while the panel shows it. For the keyboard only the free ones are stops; the open row lists them all.

### Suggested Names
Names that the visitor's own AI model suggests are ordinary rows on the same sheet, under a heading with the description. Each row carries a few words on why the name fits. While the model works, a strip shows "Thinking" or "Checking" in the display voice, with its latest thoughts filling the box from below, and "stop". Then one or two sentences say which name it would take. Names with nothing free are only listed in one line. "more names", "shorter" and "more playful" add to the block. There are no bubbles, avatars or sparkles: it is a search result, not a chat.

### Result Row
A save star, the name in mono (label in Soft Ink, ending leading), the state word in caps when the heading does not say it, and two actions at the right: "why?" and the boxed Register. Rows are divided by 1px Pencil Hairline. Everything else about a domain is in the side panel.

Lists are split by what the visitor can do next. **Unsure** holds up to two lists, each with one plain line: "no answer" (a resolver did not answer; "try these again" asks DNS again, which is as private as the first check) and "DNS cannot tell". **Taken** has a list per kind, in the order expiring, for sale, parked, taken, reserved, so names that can still come to you lead. Closed, it is a single line of struck-through endings in the same order. On touch screens the star and caption links get a 44px hit area without changing how they look.

## Do's and Don'ts

### Do:
- **Do** keep Ballpoint Blue for marks made by hand: pen answers on stamps, free endings, saves, the caret, selection and focus.
- **Do** keep Printer's Red for group letters and the rules under the masthead and above the explanation; use Red for Type for error text.
- **Do** show taken with graphite strikes, halftone and Worn Ink, so it recedes.
- **Do** keep one solid ink button per decision (the check button, or the consent confirm) and make everything secondary an underlined caption link.
- **Do** draw state with line: a second inner line for pressed or active, dashed for unsure or warning, a dot for not asked.
- **Do** use 2px ink borders and 3 to 10px corners, and print boxes on Stamp Stock over grained Newsprint.
- **Do** set display, headings, codes and labels in condensed Archivo caps, sentences in Archivo at width 94, and domain names in Red Hat Mono.
- **Do** animate only pen strokes, each drawn once (640ms loops, 260ms strikes), and what comes in over the page. Remove all motion under `prefers-reduced-motion`.
- **Do** put details and choices in the side panel, and keep the page behind it still.
- **Do** define a light newsprint value and a dark charcoal value for every new token.

### Don't:
- **Don't** make it look like a registrar storefront: no bright banners, green success ticks, "BUY NOW" urgency or cart upsells.
- **Don't** fall into the hacker-terminal cliché: no green-on-black, and no interface set entirely in mono.
- **Don't** use generic SaaS gradients: no purple-blue heroes, glassmorphism or stock dashboard chrome.
- **Don't** set headings or state words in italic serif or as lowercase whispered phrases; quiet comes from grey paper, soft ink and small caps.
- **Don't** use blue for structure or decoration, or red to mark a result as free or taken.
- **Don't** add drop shadows, glows or blur for elevation; tiptil is flat print.
- **Don't** use pills or large radii; every box is near-square.
- **Don't** track caps labels wider than 0.02em.
- **Don't** overdo the punched card: faint guide holes are enough.
- **Don't** advertise AI to someone who has it switched off.
- **Don't** load fonts, icons or images from a third-party CDN. Everything ships with the app.

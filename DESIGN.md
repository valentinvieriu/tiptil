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
  group-key:
    backgroundColor: "transparent"
    textColor: "{colors.press-black}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 11px 0 6px"
    height: "36px"
  group-key-all:
    backgroundColor: "{colors.press-black}"
    textColor: "{colors.newsprint}"
  group-letter:
    backgroundColor: "{colors.printers-red}"
    textColor: "{colors.knockout-paper}"
    rounded: "{rounded.stamp}"
    size: "24px"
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
    padding: "16px 18px"
  saved-count:
    backgroundColor: "{colors.ballpoint-blue}"
    textColor: "{colors.newsprint}"
    rounded: "{rounded.stamp}"
    height: "18px"
---

# Design System: tiptil

## Overview

**Creative North Star: "The Marked-Up Catalog"**

Tiptil is a catalog printed on grey newsprint and read with a pen. The name you type is printed once for every ending you choose, each as a numbered stamp in a lettered group, the way a convention circle catalog lists its tables. Answers come back as hand marks on that print. A ballpoint loop circles what is free. A graphite strike crosses out what is taken. A question mark sits on what is unsure. Everything else is soft black ink, 2px rules and one red spot colour, used the way a cheap two-colour print job would use it.

The mood is **discreet**. The page stays quiet because the paper is grey, not white, the ink is soft, and the only saturated colours are a small red for the printer's structure and a single ballpoint blue for marks. It does not whisper in italic serif or lowercase phrases. The voice is plain condensed caps at small sizes, and the one loud element is the page question. The page is dense like a printed listing: three columns ruled apart in ink, stamps packed in a grid, and tight captions under every cell.

The light "newsprint" edition is the default. The dark edition is the same catalog printed on ink-soaked charcoal stock, with pale ink, a lighter red and gel-pen blue. The system follows the visitor's system preference until they choose. The look rejects three things the user named: a registrar storefront (bright banners, green success ticks, BUY NOW urgency, cart upsells), the hacker-terminal cliché (green-on-black, an interface set entirely in mono), and generic SaaS gradients (purple-blue heroes, glassmorphism, stock dashboard chrome).

**Key Characteristics:**
- Grey newsprint with visible paper grain; soft black ink; flat, with no structural shadows.
- Three colours of meaning: ink prints, red structures, ballpoint blue marks by hand. Graphite crosses out.
- One family in two widths: condensed black caps for display, codes and labels; near-normal width for reading. Mono only for domain names.
- 2px ink borders and near-square corners (3 to 10px). A second line inside a box means pressed or active.
- Motion is pen strokes only, each drawn once. Under reduced motion nothing moves.

## Colors

A low-chroma warm-grey paper-and-ink ramp carries the whole page; red and ballpoint blue are spent like a second and third plate, each with one job.

### Primary
- **Ballpoint Blue** (`ballpoint-blue`; dark edition `gel-pen-blue`): the hand. It draws the loops around free stamps, the double loop on confirmed ones, the ? on unsure ones, the $ on names for sale, the small clock on expiring ones, the price tag on parked ones, the rings that dot the i's of the wordmark, and the loop around the "free" group title. It also colours what the pen has marked in text: the ending of a free name, the "likely free" state word, the free count, the filled save star, the saved count box, the text caret, the selection and the focus ring. **Ballpoint Wash** (`ballpoint-wash`) tints a result row for a moment when you arrive at it from its stamp.

### Secondary
- **Printer's Red** (`printers-red`; dark edition `night-printers-red`): the spot colour. It fills the group letter blocks (A, B, C) in the catalog, the group keys and the Progress plan, draws the 2px rule under the masthead, the dotted route across the Progress plan, the latest footprint and the stop dot. Type knocked out of it uses **Knockout Paper** (`knockout-paper`).
- **Red for Type** (`printers-red-type`; dark edition `night-printers-red-type`): Printer's Red darkened (or lightened at night) so small type passes contrast. It is used for the group letters in legends, the "Now checking" line, and, as the one functional exception, for errors: the invalid field border and note, the danger notice, the "registered" fact, and a confirming "clear".

### Tertiary
- **Graphite** (`graphite`; dark edition `night-graphite`): the pencil that crosses out taken names. It draws the strikes and their thin lifted tails over taken stamps, the strike on Progress tables, and the line-through on taken endings. It is never used for text.

### Neutral
- **Newsprint** (`newsprint`; dark edition `night-newsprint`): the page, under a fractal-noise grain. It is also the `theme-color`.
- **Stamp Stock** (`stamp-stock`): lighter paper inside anything printed as a box: stamps, the search field, notices, consent boxes, evidence, the ending picker.
- **Pulp Shade** (`pulp-shade`): the darker stock of taken tables on the Progress plan.
- **Press Black** (`press-black`; dark edition `night-press-ink`): text, every border and rule, and the fill of the one solid button.
- **Soft Ink** (`soft-ink`): the lede, notes, explanations and the shared label part of a domain name.
- **Worn Ink** (`worn-ink`): counts, codes, pending stamps and taken stamp type. It still passes 4.5:1 on both papers.
- **Pencil Hairline** (`pencil-hairline`): 1px dividers between result rows, saved items and picker groups.
- **Halftone Dot** (`halftone-dot`): the 4px dot screen printed on taken stamps.

Every neutral has a `night-*` twin. Add both when you add a token.

### Named Rules
**The Hand Is Blue Rule.** Ballpoint blue means a mark made by a hand: tiptil's pen answering, or the visitor's own caret, selection, focus and saves. Never use it for structure, headings or decoration.

**The Spot Colour Rule.** Printer's Red is the printer's structure: group letters, the masthead rule and the Progress plan's route and position. Its type-weight twin also marks errors. It never marks a result as free or taken.

**The Pencil Recedes Rule.** Taken is shown by graphite strikes, halftone and Worn Ink, so it steps back. Taken never gets a colour of its own.

## Typography

**Display Font:** Archivo Variable at width 62 (with Arial Narrow, Roboto Condensed)
**Body Font:** Archivo Variable at width 94 (with ui-sans-serif, system-ui)
**Label/Mono Font:** Archivo Variable at width 75 for labels; Red Hat Mono Variable for domain names (with ui-monospace, SF Mono, Menlo)

**Character:** One grotesque family set at different widths gives the catalog both of its voices: condensed black caps for what is printed big (the page question, headings, stamp endings, codes) and a near-normal width for plain reading. Red Hat Mono appears only where a domain name appears, so names line up as exact strings. Both families are bundled with the app and never fetched from a font CDN.

### Hierarchy
- **Display** (850, `clamp(3.1rem, 5vw, 5.3rem)`, line-height 0.86, uppercase): the page question "Is your name still free?", on three lines with balanced wrapping. One per page; 3.2rem on phones.
- **Headline** (850, 1.45 to 2.6rem, line-height 0.82 to 0.95, uppercase): the masthead title (2.6rem), the "Endings" header (2.1rem), result group titles (1.9rem), consent titles (1.45rem) and the "nothing looks free" line (1.6rem).
- **Title** (800, width 75, 1.05rem, uppercase, 0.02em): panel headings such as Progress, Saved and How it works.
- **Lede** (400, width 94, 1.02rem, line-height 1.55, max 40ch): the sentence under the page question, in Soft Ink.
- **Body** (400, width 94, 15px, line-height 1.5): notes, explanations, consent and evidence text at 0.84 to 0.9rem, lines up to 62 to 70ch. `strong` is 650.
- **Label** (700, width 75, 0.72 to 0.86rem, uppercase, 0.02em, tabular figures): codes such as A-01, state words, key entries, nav links, buttons, facts and counts.
- **Stamp** (800, width 62, sized to the stamp): the ending printed inside a stamp. Its size is a share of the stamp's width (34% for three characters down to 12% for eleven or more), so long endings still fit.
- **Name** (Red Hat Mono 400, 1.3rem, line-height 1.2): a domain name in a result row and in the search field. The label is Soft Ink; the ending is 600 in Press Black, or in Ballpoint Blue when free.
- **Wordmark** (900, width 62, line-height 0.8): "tiptil" in lowercase with dotless i's whose dots are hand-drawn ballpoint rings. 3.6rem in the masthead, 1.9rem in the imprint.

### Named Rules
**The Two Widths Rule.** Condensed caps are for print that is scanned (display, headings, codes, labels, buttons); near-normal width is for sentences. Never set a sentence in condensed caps, and never set a heading in italic or lowercase.

**The Never Tracked Wide Rule.** Caps labels stay at 0.02em letter-spacing. Quiet comes from small size and Soft Ink, not from wide tracking.

**The Mono Is for Names Rule.** Red Hat Mono is only for domain names, endings typed by the visitor and the technical log. The interface around them is never mono.

## Layout

The page is a printed spread `min(100% - 48px, 1400px)` wide (32px of gutter under 640px). The masthead is a strip closed by a 2px red rule: the wordmark, a 2px vertical ink rule, "Domain checker" in condensed caps, the two-line tagline in label caps, and the nav at the right.

Below it, three columns sit side by side and are separated by 1.5px ink rules, like columns on a printed page: the index column (the page question, the form, then How it works on its own below it, `minmax(290px, 1fr)`), the catalog column (`1.9fr`), and the right rail (`minmax(280px, 0.95fr)`). Columns are 30px apart, with 30px of padding inside each rule. The rail holds the Progress panel and then the Saved panel, 22px apart, as one sticky unit 14px from the top. It is capped at the viewport height minus 28px and scrolls inside itself when the saved list grows long.

Under 1180px the rail dissolves and its panels become cells of a two-column spread. The left column runs index, Progress, Saved, How it works, and the catalog spans the right. The tagline hides. Under 820px everything stacks in the order index, catalog, Progress, Saved, How it works, so the answer comes right after the form, and a 2px ink rule separates the catalog and the side panels from what comes before them. Under 760px result rows stack, with actions moving below the name, spanning from the code column to the right edge so a free row's three actions stay on one line.

At every width, once a search exists, the **tally strip** sticks to the top of the catalog column. During a check it reads "Checking 12 of 40 · 3 free so far" (with the tiny footprints at 1180px and below). After the check it holds the tally as caption buttons ("21 free", "18 unsure", "66 taken"; zero counts hidden except free, the free count in Ballpoint Blue) that scroll to and focus each group title. With a result filter on, it counts the filtered rows, says "filtered" and offers "clear filter". In-page jumps (the tally, the masthead's Saved and How it works) scroll instead of changing the URL fragment, because the fragment holds the search.

**The Lists Stay Apart Rule.** Saved never sits next to the Recent names under the form. The two lists of names are kept in separate places at every width, so a saved name is never mistaken for a recent search.

The catalog is an `auto-fill` grid of 92px-minimum stamps with 22px × 18px gaps, three columns on phones. Past 40 endings it packs: stamps become 70px wide at a 16:10 ratio with 12px × 10px gaps (four columns on phones), and captions drop their state word. Groups are ruled off by a 1.5px ink line under their header, 30px apart. Result groups sit 46px apart under a 2px rule. The spacing rhythm is 6, 8, 14, 22, 30 and 46px.

## Elevation & Depth

Tiptil is flat, like print. No element casts a drop shadow. Depth comes from the paper itself: Stamp Stock is lighter than Newsprint for anything printed as a box, Pulp Shade and halftone are darker for what has receded, and the grain sits under everything. Ink borders do the rest. The only `box-shadow` values in the system are inset second lines and a highlight ring, and both draw lines, not depth.

### Shadow Vocabulary
- **Double Line** (`box-shadow: inset 0 0 0 2px var(--tt-paper), inset 0 0 0 3.5px var(--tt-ink)`): a second ink line inside a box. Marks a hovered or pressed button, a half-picked group key and the focused search field. Small controls use 1.5px and 2.5px.
- **Paper Line** (`box-shadow: inset 0 0 0 2px var(--tt-paper)`): the hover state of solid ink buttons, a paper line cut inside the fill.
- **Arrival Ring** (`box-shadow: 0 0 0 2px var(--tt-biro)` on a Ballpoint Wash): a result row you jumped to from its stamp.

### Named Rules
**The Double Line Rule.** A second line inside a box means pressed or active. Do not signal state with lift, glow or colour shift instead.

**The Flat Print Rule.** No structural drop shadows, no glows, no blur. If something needs to stand forward, print it on Stamp Stock with an ink border.

## Shapes

Everything is a printed box with near-square corners: 3px for stamps, count boxes, group letters and the numbered steps in How it works; 4px for ending chips, recent chips and variations; 6px for buttons, the search field and filter inputs; 8px for notices and evidence; 10px for panels and for everything that opens over the page (the consent question, the endings list, the key to the marks). Nothing is a pill. Borders are ink: 2px for panels, primary controls and major rules, 1.5px for stamps, notices, chips and column rules, and 1px Pencil Hairline for row dividers. Line style carries state. A dashed border means unsure or a warning, a dotted border means skipped, and a dashed 2px box holds "nothing looks free". The only curved forms are hand-drawn: loops, rings, the ?, the $, the footprints.

## Components

Controls are printed boxes and underlined captions, with one solid ink fill per decision.

### Buttons
- **Shape:** near-square (6px), 2px ink border, condensed caps at width 72 and weight 800.
- **Ink** (`button-ink`): the one solid fill, Press Black with Newsprint type. It is the check button ("check 18 domains", 52px tall, full width on phones). The small version (`button-ink-sm`) agrees to the consent question ("ask the registry"). Hover cuts a paper line inside the fill.
- **Box** (`button-box`, `button-box-sm`): a transparent box with an ink border. Used for Stop, Choose endings and Register (small, keeping the full 2px border, with an outward arrow). Hover or pressed adds the Double Line.
- **Caption link** (`caption-link`): an underlined condensed caps label with a Worn Ink underline 4px below the baseline that darkens to Press Black on hover or when expanded. This is the default for everything secondary: "why?", "confirm", "show all", "not now", "clear".
- **Hover / Focus:** 140ms ease on shadow, background and colour. Focus is a 2px Ballpoint Blue outline 3px out. Disabled drops to 45% opacity.

### Chips
- **Group keys** (`group-key`): a 36px box with a red-outlined letter square, the group name in caps and a count. When all its endings are picked it fills with ink and its letter square fills red (`group-key-all`). When some are picked it gets the Double Line and a red letter.
- **Ending chips** (`ending-chip`): 30px mono chips with a 1.2px Worn Ink border. When selected they fill with ink (`ending-chip-selected`).
- **Recent and variation chips:** 30 to 32px mono boxes with an ink border that take the Double Line on hover.

### Cards / Containers
- **Corner Style:** 10px for panels and consent, 8px for notices and evidence.
- **Background:** transparent on Newsprint for panels (Progress, Saved, How it works); Stamp Stock for notices, consent and evidence.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 2px Press Black for panels and consent, 1.5px for notices and evidence. Warnings are dashed; the danger notice turns its border and bold text Red for Type.
- **Internal Padding:** 14px × 16px for panels, 10px × 14px for notices, 16px × 18px for evidence, 22px × 24px for the consent question.

### Inputs / Fields
- **Style:** the search field is a 58px Stamp Stock box (54px on phones) with a 2px ink border, 6px corners, a search glass at the left and mono type at 1.3rem. Because the input is mono, a ghost ending in Worn Ink sits right after the typed text, followed by a "+17" count. A `/` key box sits on the right until you type.
- **Focus:** the Double Line inside the field; keyboard focus adds the Ballpoint Blue outline.
- **Error:** the border and the note below turn Red for Type, and suggestions appear as mono words underlined in Ballpoint Blue.
- **Secondary fields** (result filter, picker filter): 36 to 38px, 1.5px ink border, 6px corners, focus with the blue outline 2px out.

### Over the Page
- **Popups** (endings list, key to the marks): Stamp Stock with a 2px ink border and 10px corners, 8px from the button that opened them. They fade in over 140ms from 4px above. On a small touch screen they come up as a sheet from the bottom edge, with only a top border.
- **Consent question:** a dialog in the middle of the page over a dimmed sheet, because nothing else can go on until it is answered. The focus starts on "not now".
- **Hints:** one small ink box with Newsprint type, 3px corners, shared by every control that needs a word of explanation. Never the only place for something important, since touch screens do not show it.
- **Messages:** a Stamp Stock box in the bottom right corner with a 2px ink border and 8px corners. "Remove all" acts at once and offers "undo" here for 10 seconds.

### Navigation
- **Masthead nav:** condensed caps links in Press Black, underlined only on hover. There are no pills or boxes.
- **Theme toggle:** an 11px circle and the words "Dark theme". The circle is half inked by day and full at night; the words stay the same, so the control always has one name.
- **Saved count:** a small Ballpoint Blue box with Newsprint figures, because saving is a mark you make.
- **Mobile:** "How it works" hides and the nav wraps under the wordmark.
- **Segmented filter:** joined 38px boxes sharing their 1.5px borders, with outer corners of 6px. The pressed segment fills with ink.

### Stamp Catalog (signature)
Every chosen ending is printed as a near-square stamp (4:3, 1.5px ink border, Stamp Stock) with its ending in condensed black caps, and a caption under it with its code (A-01) and, once answered, its state word. Groups open with a red letter block, the group name and a count, over a 1.5px ink rule. Before a check, the catalog is an unmarked preview with a first-run key that explains each mark. During a check, a key strip lists only the marks on the page, and "what do the marks mean?" opens the full key. As answers land, the pen draws over each stamp, running past its edges like a real biro. Free gets one of three hand-drawn loops (chosen per ending so a page never looks stamped); confirmed gets a second loop; unsure and error get a ? at the corner and a dashed border; taken gets a graphite strike with a thinner lifted tail, halftone and Worn Ink type. Three kinds of taken name add a blue mark to the strike, because they can still come to you: a price tag for parked, a $ for sale, a small clock for expiring. Reserved is crossed out twice in graphite, with no blue, because nobody can have it. Pending stamps print in Worn Ink, and skipped stamps are dotted at 45%. Hovering a marked stamp adds an ink outline 2px out, and clicking it jumps to its result row. For the keyboard the stamps are one stop: the arrow keys move between them and Enter jumps.

### Progress Plan (signature)
The Progress panel is a floor plan of the check: one small table per ending, grouped behind red letter blocks, with aisles between the rows and a faint dotted red route snaking through them. As answers arrive, footprints walk the route (alternating left and right, 240ms fade-in each). The latest print is red, and a red dot marks where the walk has reached. Tables take miniature marks: a blue ring for free (two for confirmed), a dashed blue box for unsure, a graphite strike on Pulp Shade for taken, and a small blue mark at the corner for parked, for sale and expiring. Reserved gets a second strike. The foot of the panel reads "Checking 12 of 40" in tabular figures and carries the progressbar semantics. Below desktop width, the pinned strip repeats the idea as a row of tiny tilted prints.

### Result Row
A save star, the code in Worn Ink caps, the name in mono (label in Soft Ink, ending leading), the state word in caps in its tone, one plain line of reason, and actions on the right: caption links for "confirm" and "why?", then the boxed Register. Rows are divided by 1px Pencil Hairline. "why?" opens a boxed evidence note under the name with the meaning, a grid of facts (caps terms in Worn Ink) and a collapsible mono technical log. The "free" group title is circled by the same pen as the stamps.

Groups are split by what the visitor can do next. **Unsure** holds up to two sub-lists, each with a caps subhead, a count and one plain line: "no answer" (a resolver did not answer; a "check these again" link re-asks DNS, which is as private as the first check) and "DNS cannot tell" (rows as usual, with the boxed "ask a registrar"). **Taken** has a sub-list per kind, in the order expiring, for sale, parked, taken, reserved, so names that can still come to you lead. Collapsed, it is a single line of struck-through endings (1px Graphite strike) in the same order.

Compact rows (taken, parked, reserved) are one line: the name, a short state, and actions in a fixed grid pinned to the right so "why?" lines up down a list. Every ending in the taken group is struck through. The evidence note opens with what each resolver said ("Cloudflare: no such domain · Google: no such domain"), and shows only facts that apply to the row's state: no parking fact on a free name, no wildcard fact unless it was tested. It never shows a score, so nothing reads as an accuracy figure. On touch screens the star and caption links get a 44px hit area without changing how they look.

## Do's and Don'ts

### Do:
- **Do** keep Ballpoint Blue for marks made by hand: pen answers on stamps, free endings, saves, the caret, selection and focus.
- **Do** keep Printer's Red for group letters, the masthead rule and the Progress plan; use Red for Type for error text.
- **Do** show taken with graphite strikes, halftone and Worn Ink, so it recedes.
- **Do** keep one solid ink button per decision (the check button, or the consent confirm) and make everything secondary an underlined caption link.
- **Do** draw state with line: a second inner line for pressed or active, dashed for unsure or warning, dotted for skipped.
- **Do** use 2px ink borders and 3 to 10px corners, and print boxes on Stamp Stock over grained Newsprint.
- **Do** set display, headings, codes and labels in condensed Archivo caps, sentences in Archivo at width 94, and domain names in Red Hat Mono.
- **Do** animate only pen strokes, each drawn once (640ms loops, 260ms strikes), and footprints fading in. Remove all motion under `prefers-reduced-motion`.
- **Do** define a light newsprint value and a dark charcoal value for every new token.
- **Do** label the signature panels in plain words: "Progress", "Groups of endings", group letters A, B, C and codes like A-01.

### Don't:
- **Don't** make it look like a registrar storefront: no bright banners, green success ticks, "BUY NOW" urgency or cart upsells.
- **Don't** fall into the hacker-terminal cliché: no green-on-black, and no interface set entirely in mono.
- **Don't** use generic SaaS gradients: no purple-blue heroes, glassmorphism or stock dashboard chrome.
- **Don't** set headings or state words in italic serif or as lowercase whispered phrases; quiet comes from grey paper, soft ink and small caps.
- **Don't** use blue for structure or decoration, or red to mark a result as free or taken.
- **Don't** add drop shadows, glows or blur for elevation; tiptil is flat print.
- **Don't** use pills or large radii; every box is near-square.
- **Don't** track caps labels wider than 0.02em.
- **Don't** use the word "hall" in visible copy.
- **Don't** load fonts, icons or images from a third-party CDN. Everything ships with the app.

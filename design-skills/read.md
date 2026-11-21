# Read - articles, documentation, long-form

> Adapted from: Open Design (Apache-2.0) `craft/typography-hierarchy-editorial.md` · Impeccable (Apache-2.0) Read mode notes in `operate.md`, v4.3.1 · reading-behaviour findings restated from Nielsen Norman Group.

The visitor came to understand something. Structure for comprehension first, then make the
reading worth staying in.

## The reading column

- Measure 60-70 characters. Sustained reading wants a tighter column than UI text.
- Body 16-18px, line height 1.6-1.7 for serif, 1.5-1.6 for sans.
- `text-align: start`, ragged edge. Never justified on the web.
- Space between paragraphs **or** a first-line indent, never both.
- Nothing decorative inside the column: badges, chips and UI chrome belong outside the
  measure. Functional inline elements - a copy button on a code block, an anchor link on a
  heading - are fine.

## Hierarchy

Editorial hierarchy is carried by scale jumps and whitespace, not by weight.

| Element           | Size    | Weight           | Notes                                              |
| ----------------- | ------- | ---------------- | -------------------------------------------------- |
| Display headline  | 56-96px | light or regular | tracking −0.02 to −0.04em                          |
| Deck / standfirst | 18-24px | regular          | the gap to the headline is the editorial signature |
| Byline, dateline  | 12-14px | regular/medium   | +0.02-0.04em, recedes                              |
| Body              | 16-18px | regular          | the rhythm carrier                                 |
| Pull quote        | 28-40px | regular or light | breaks the column, no box                          |
| Caption           | 12-13px | regular          | tight to its image                                 |
| Section label     | 11-12px | medium           | +0.06-0.1em if caps; wayfinding only               |

A bold display headline reads as advertising. Light or regular at a large size reads as
editorial.

## Pacing

- Vary the space between sections. Uniform section padding is what makes a page read as a
  list of blocks.
- One pull quote per long article, two at the very most, and it breaks the column - full
  width or offset. A pull quote with a border, tint or card treatment is a callout, not a
  pull quote.
- Not every content shift needs a heading. Space can do the work.
- Bold in body copy means "this matters beyond the sentence": one or two phrases per 400
  words.

## Structure a reader can use

- One `<h1>`, then honest `<h2>`/`<h3>` nesting - this is the table of contents, whether or
  not you render one.
- Long-form gets a contents list and, above ~1500 words, in-page anchors with
  `scroll-margin-top` so a sticky header does not cover the target.
- First paragraph answers the question in the headline. Front-load: people scan the first
  two paragraphs and the start of each line.
- Images get captions and real alt text; a decorative divider does not.
- Show reading time or word count only if it is true.

## Documentation specifics

- Code blocks: monospace here is functional, not costume. Language label, copy button,
  no horizontal scroll for the common case.
- Keep a persistent way back to the section index on wide screens; collapse it to a
  single control on narrow ones.
- One idea per page beats one page per feature area.

## Check

- The article is readable at 200% zoom without horizontal scrolling.
- Heading levels match the visual hierarchy.
- No two adjacent levels share size, weight and spacing.
- The column measure holds at every width.

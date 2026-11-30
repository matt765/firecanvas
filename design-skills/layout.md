# Layout and space

> Adapted from: Impeccable (Apache-2.0) `layout.md`, v4.3.1 · Open Design (Apache-2.0) spatial and responsive craft · Every Layout and Utopia for scale reasoning.

## Spacing

Work from an 8px base - 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160, 200 - and drop to 4px
steps only inside dense UI, where 12px and 20px do real work. Name steps by relationship
(`--space-sm`), not by value. Use `gap` for sibling rhythm instead of margins on children.

Rhythm is contrast between tight and generous. Related things sit close, unrelated things
sit far apart, and a heading gets more space above it than below. One spacing value
repeated down the page gives everything equal weight, which is the same as giving nothing
weight.

How generous depends on the mode:

- **Persuade and Experience:** at 1440px, sections sit 128-200px apart, and the space
  between sections is at least 1.5× the largest gap inside any of them. The hero gets the
  most air on the page, and one element per fold is allowed to own the space around it.
  Dense is a choice for dashboards and catalogues, not the default for a landing page. A
  cramped landing page reads as cheap faster than any colour choice; when in doubt, double
  the space between sections and keep groups tight inside them.
- **Operate:** density is a feature; 16-48px between groups is usually right.
- **Read:** the column sets the rhythm; generous above headings, tight within paragraphs.

## Grouping

Proximity groups things before any container does. Reach for a border, a surface or a card
only when proximity genuinely cannot carry it - an interactive container, a comparison
grid, a bounded region. If removing the border, background, shadow and radius costs
nothing in interaction or understanding, it was never a card. Never nest cards.

## Structure

- Let the topology follow the content. Repeated equal columns are right when the items
  really are equivalent, and a framework default when they are not.
- `grid-template-columns: repeat(auto-fit, minmax(280px, 1fr))` gives a responsive grid
  with no breakpoints.
- Break symmetry deliberately: an offset, an oversized element, a column that runs wider
  than its neighbours. A centred stack of hero, three cards and a CTA is the template.
- Constrain text with `max-width` plus auto margins (roughly 1100-1400px for a marketing
  page), never a fixed pixel `width` on the container. Backgrounds, colour fields and
  images may still run full-bleed past that container.
- Optical alignment beats mathematical alignment. Text at `margin-left: 0` reads as
  indented; a play triangle inside a circle needs a nudge right.

## Squint test

Blur the page. You should still see the primary element, then the secondary, then the
groups, in that order. If everything survives blurring at the same weight, hierarchy is
missing - and the fix is usually space and scale, not another container.

## It has to survive being narrowed

Design at the width you were asked for, then carry the layout down to about 360px:
columns become rows, fixed gaps become relative, type scales down.

- Never `overflow: hidden` to hide what a narrow width pushes out. That hides the symptom.
- Never a pixel `width` on anything that holds the page.
- Images and media: `max-width: 100%`, plus `width`/`height` or `aspect-ratio` so nothing
  jumps as they load.
- Tables get their own `overflow-x: auto` container, or turn into rows of labelled pairs.
- A page with no media query at all is the tell.

## Depth

A semantic z-index scale - dropdown 100, sticky 200, modal backdrop 300, modal 400, toast
500, tooltip 600 - beats `z-index: 9999`. Shadows stay subtle: if you notice the shadow
before the element, it is too strong. One elevation signal per element: a border or a
shadow, not both.

## Touch and hit areas

44×44px targets on touch and on iOS, 48×48dp on Android; 24×24px is the absolute web
floor (WCAG 2.2 SC 2.5.8, level AA), and 44×44px is also the AAA bar. The size holds even
when the visible mark is smaller - expand with padding or a pseudo-element. Space adjacent
targets so a thumb cannot hit two. Below 24px, the exception you are relying on is
spacing: a 24px exclusion circle around the target must not touch its neighbours.

## Check

- Squint test passes at every width.
- Spacing comes from the scale, with deliberate exceptions.
- Related content groups without needing chrome.
- Nothing scrolls horizontally at 360px.

# Craft floor

> Adapted from: Impeccable (Apache-2.0) `skill/reference/craft-floor.md`, v4.3.1 · refero_skill (MIT) `craft-details.md` · Impeccable (Apache-2.0) pre-v4 brand register (single kicker) · thresholds from WCAG 2.2 AA.
> Read before writing any UI, including small edits. Never announce the checklist; just meet it.

The floor is mechanical. It never picks the direction - it stops a good direction from
shipping rough. A pinned brief overrides anything here; your own habit does not.

## Verify on the built result

- **Contrast.** Body and placeholder text at least 4.5:1. Large text (24px, or 18.5px
  bold) and interactive controls at least 3:1. On a coloured surface, tint secondary text
  from that hue or from the foreground - never flat grey on colour.
- **Depth.** A shadow has an offset and a soft blur. A zero-offset coloured halo is
  decoration, not depth. Declare elevation once: a border or a shadow, not both.
- **Spacing.** Tight inside a group, generous between groups, more space above a heading
  than below it. One value repeated everywhere is not rhythm. On Persuade and Experience
  surfaces, sections sit 128-200px apart at 1440px (`layout.md`).
- **Type.** Measure 45-75 characters. On Operate and Read, display tops out at 6rem
  (96px); Persuade and Experience follow the larger scale in `typography.md`. Tracking
  floor −0.04em, and −0.02 to −0.03em usually reads better. Real copy at every width,
  nothing overflowing.
- **States.** Hover, focus, active, disabled, loading, error, empty - drawn, not assumed.
- **Browser surfaces.** Text selection, caret, scrollbars, focus rings, underline offset
  and tabular numerals ship with browser defaults that belong to no design. Theme them
  from the palette. It is the cheapest signal that a page was built rather than assembled,
  and the one most reliably skipped.
- **Copy.** Buttons name their action. Errors name the problem and the recovery.
- **Coverage.** Everything the brief asked for is present and findable in seconds.

## Refuse by default

Category defaults, not crimes: the brief can earn any of them, and every entry reads the
way `anti-ai-slop.md` says its lists read. Reaching for one on a free axis by habit means
you stopped deciding.

**Page scaffolds**

- Identical cards of icon + heading + text used as the structure of a page. Cards are the
  lazy container; nested cards are always wrong.
- The hero-metric template: huge number, small label, three supporting stats.
- A modal for a task that needs neither interruption nor protected focus.

**Surface habits**

- Glass, blur and coloured glow as default decoration. When the named lane is built on
  them (`expressive.md`), they are the lane, not a habit.
- A coloured `border-left` thicker than 1px on cards, list items, callouts or alerts, used
  as decoration rather than as status.
- Hard offset shadows (`box-shadow: 4px 4px 0`) outside a world that is genuinely
  neobrutalist.
- Sparklines, progress rings and soft-shadowed rounded rectangles standing in for content.
- Monospace as a costume for "technical" rather than for code, data or measurement.
- A system display face (Impact, Arial Black, the platform sans) as the display voice.
- Styleless clip-art, CSS imitating photography, and random blobs. A crafted SVG
  illustration with a clear character - a sticker, an emblem, a map, contour lines, a
  diagram, a simple scene - is welcome. Grain and texture are fine when the lane is
  physical - print, paper, risograph, film - and wrong as a sprinkle on a lane that is
  not.

**Interaction**

- `outline: none` with no `:focus-visible` replacement.
- `transition: all`. Name the properties.
- Animating an image on hover, directly or through its parent - give the container the
  feedback instead.
- Blocking paste, disabling zoom (`user-scalable=no`), or autofocus with no reason.

## Finish, then stop

With every check green, spend the page on the committed direction. When torn between
refined and committed, commit.

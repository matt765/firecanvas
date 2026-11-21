# Redesign audit

> Source: taste-skill (MIT) `skills/redesign-skill/SKILL.md`, adapted and de-duplicated against the rest of this folder, including its static surface and layout upgrades.
> Read when the task is improving something that already exists, not designing from scratch.

Three passes: scan what is there, name what is wrong, fix it inside the existing structure.
Do not rewrite a page from zero because it is easier than reading it.

## What never changes silently

URL structure, navigation labels, form field names, the brand wordmark, legal copy, and any
factual claim. Those are decisions someone made outside the design. Change them only when
asked, and say that you did.

## Diagnose in this order

**1. Type.** Default faces, or one of the reflex-reject faces used on autopilot. Headlines
too safe: no scale contrast, no tracking. Body copy wider than 75 characters. Only 400 and
700 available. Numbers not tabular. ALL CAPS with no letter-spacing. Orphans.

**2. Colour and surfaces.** Pure `#000` or `#fff` fields. Two accents competing. Warm and
cool greys mixed. Generic black shadows. A single dark section dropped into a light page.
Grey text on a coloured background. Accent used on six things.

**3. Layout.** Everything centred and symmetric. Three equal cards as the answer to every
section. Cards of equal height forced by flex with buttons floating at random heights.
No `max-width` container. One radius on everything. Uniform section padding all the way
down. No breathing room between groups.

**4. States and interaction.** No hover on clickable things, no `:focus-visible`, no active
feedback. Instant or missing transitions. No loading, empty or error states. Dead links
(`href="#"`). No current-page marker in the nav.

**5. Content.** Placeholder names, round invented numbers, lorem ipsum, identical dates,
one avatar repeated, Title Case On Everything, exclamation marks in success messages,
"Oops!" errors, the banned vocabulary in `ux-writing.md`.

**6. Structure.** Div soup instead of `<header>`, `<main>`, `<nav>`, `<article>`. Missing
alt text. `z-index: 9999`. Inline styles fighting the stylesheet. Fixed pixel widths.
Missing `<title>`, description, favicon.

## Fix in this order

Biggest effect, lowest risk first:

1. **Type** - the face, then the scale, then tracking. The single largest visible gain.
2. **Colour** - remove the competing accent, fix contrast failures, unify the greys.
3. **States** - hover, focus, active, disabled. Makes a dead page feel alive.
4. **Space and structure** - container width, grouping, rhythm, alignment.
5. **Replace the clichés** - the patterns listed in `anti-ai-slop.md`.
6. **Loading, empty and error states.**
7. **Final typographic polish** - optical alignment, balance, tabular numerals.

## Upgrades worth reaching for

When a section needs more than repair: real photography instead of an abstract shape; one
oversized typographic moment instead of three decorated cards; an asymmetric or broken grid
where symmetry has flattened everything; a table where cards were pretending; genuine
density where the content is dense.

On Persuade and Experience pages, flatness is usually the problem:

- **Missing whitespace.** Double the space between sections before touching anything else.
- **Headlines without presence.** Raise the display size, tighten tracking, drop line
  height to 0.9-1.1.
- **No overlap or depth.** Let an image or a screenshot cross a section boundary with a
  negative margin or a `transform`.
- **Empty, flat sections.** Give one of them a full colour field or a full-bleed image.
- **Generic black shadows.** Tint them with the surrounding hue, from one light direction.
- **A physical lane rendered sterile.** Add the texture the lane implies - grain, paper,
  halftone, as a static overlay - and nothing the lane does not imply.
- **An abstract shape where the product should be.** Replace it with the product built in
  HTML: an app view in a window frame, a terminal with output, a flow diagram, an
  annotated chart, with concrete content.
- **Symmetry that flattened everything.** Break the grid on purpose: offset a column,
  let one element ignore the columns and overlap or bleed off the edge.
- **Too many things competing.** Maximise empty space around a single element so it owns
  the fold.
- **Glass that looks like a blur filter.** When the lane is built on glass, make it true
  glass as a still surface: backdrop blur plus a 1px light inner border and a faint inner
  shadow for the edge.
- **A headline with nothing behind it.** On an image-led lane, mask a photograph into very
  large type with `background-clip: text`, keeping a solid fallback colour for contrast.

`expressive.md` has the rest of these moves.

What not to reach for: entrance animations, scroll-driven reveals, parallax, sticky card
stacks, split-screen scrolling and custom scrolling - variants are static, so these are
invisible at best. Glass panels, coloured glows and grain overlays applied because they
are fashionable rather than because the lane is built on them read as the problem, not the
solution.

## Rules

- Work with what is there. No framework migrations, no rewrites of working markup.
- Keep changes reviewable: a stack of small targeted fixes beats one big diff.
- Do not break a working feature to make a visual point.
- Re-run `craft-floor.md` and `anti-ai-slop.md` on the result, then stop.

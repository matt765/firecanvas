# Colour

> Adapted from: Impeccable (Apache-2.0) `colorize.md` and `new-work.md` colour strategies, v4.3.1 · Open Design (Apache-2.0) `craft/color.md` · refero_skill (MIT) `references/color.md` · contrast thresholds from WCAG 2.2 AA; role scale after Radix Colors.

## Strategy before swatches

Name the strategy first, then pick colours:

- **Restrained** - neutrals plus one accent. The default when the visitor came to operate
  or to read.
- **Committed** - one saturated colour carries 30-60% of the surface.
- **Full palette** - three or four named roles, each with a job.
- **Drenched** - the surface _is_ the colour.

Persuade and Experience surfaces have permission for the bolder three; take it when the
brief allows. Colour commits at page scale - a field that owns a region, not accents
sprinkled over neutral.

Light or dark is never a category default. Write one sentence about the physical scene -
who uses this, where, under what light - and let it force the answer. When the brief says
nothing, light is the professional baseline; dark-by-default is an AI fingerprint. When
the brief asks for dark, that warning does not apply: build dark with full commitment -
composed surfaces, a real accent, colour fields - not a cautious charcoal.

## Build roles, not a bag of colours

Every palette needs: canvas, elevated surface, primary text, secondary text, border,
action/focus/selection, and - only if the product uses them - success, warning, error,
info. Name tokens by role (`--accent`, `--surface`), never by hue (`--blue-500`), or
theming is impossible later.

A useful share of pixels on a Restrained palette: neutrals 70-90%, accent 5-10%,
semantic 0-5%, decorative effects under 1%.

**Accent discipline.** On a Restrained palette, two visible uses per screen, maximum.
Links count. Hover and focus rings count. If the accent is on six things, none of them is
the action. Under Committed, Full palette or Drenched the colour carries the surface and
that budget does not apply - the primary action still has to stand out from the field it
sits on.

## OKLCH, and building ramps

Prefer `oklch(L C H)` for a new palette: lightness and chroma move predictably, which
neither hex nor HSL gives you. Hold hue and chroma while you vary lightness for a ramp, and
reduce chroma as you approach white or black - high chroma at extreme lightness looks
cheap. Keep chroma below 0.37 to stay in gamut, and gate anything brighter behind
`@media (color-gamut: p3)`.

Pure grey is flat next to a coloured brand: 0.005-0.015 chroma toward the brand hue reads
as cohesion without reading as tinted. This is a tool, not a law - a genuinely neutral grey
is right in plenty of worlds. Never `#000` or `#fff` for large fields: `#0f0f0f` on
`#f0f0f0`, or the OKLCH equivalents, are calmer.

## Contrast

| Pair                                                 | Minimum |
| ---------------------------------------------------- | ------- |
| Body and placeholder text                            | 4.5:1   |
| Large text (24px, or 18.5px bold)                    | 3:1     |
| Controls, icons, focus rings, graphs and chart marks | 3:1     |

Exactly 4.5:1 passes; 4.49:1 does not. "Large" means 18pt, which is 24px - 18px regular
text still needs 4.5:1.

Grey text on a coloured background fails more often than any other pair: derive secondary
text from the surface hue instead. Check the states too - hover, disabled, text over
images, and both themes. Never let colour be the only carrier of meaning: pair it with
text, an icon or a position.

## Dark themes are composed, not inverted

Depth in dark mode comes from surface lightness, not shadow: build three steps (roughly
12%, 16%, 20% lightness) on one hue. Desaturate accents slightly, and add a hairline
`rgba(255,255,255,0.08)` border where a shadow would have gone in light mode.

## Gradients

Gradients are not the problem; _default_ gradients are. A well-made colour field can be the
strongest thing on a page, and the same technique on autopilot is the most recognisable
generated-design tell. The difference is decidable.

**A gradient is a decision when all five hold**

1. Built from this page's own palette - one or two hues, or one hue against its tinted
   neutral.
2. It owns a deliberate area: a full field, a whole section, a large shape, a surface that
   separates two levels of the page. Not the leftover space behind a centred block.
3. Smooth: interpolated in OKLCH, no banding, no visible edge where it ends.
4. Text over it keeps 4.5:1 everywhere - over the calm part of the field, on a solid panel,
   or behind a scrim.
5. It is the only decorative effect in play: one gradient per page, never stacked with
   glass, glow and coloured shadows.

**A gradient is a cliché when**

- it is the two-stop purple→blue, indigo→violet or blue→cyan wash, whatever it sits on;
- it is blurred blobs floating behind a centred hero to fill space;
- it repeats on every card, badge and section, so it distinguishes nothing;
- it is applied to text (`background-clip: text`) - emphasis comes from weight, size, or
  the colour of the whole element;
- it exists because the section felt empty - that is a composition problem.

A photograph masked into very large type with `background-clip: text` on an image-led lane
is not gradient text. It is allowed, with a solid fallback colour that keeps the contrast.

Static by default. If it moves at all, it moves slowly and respects
`prefers-reduced-motion`.

## Check

- Every colour has a role, or a stated atmospheric job.
- Attention lands on the intended action.
- The palette survives quiet, dense, error and empty states.
- Light and dark are each composed; neither is a mechanical inversion of the other.

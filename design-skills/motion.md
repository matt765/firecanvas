# Motion

> Adapted from: refero_skill (MIT) `references/motion.md` · Open Design (Apache-2.0) `craft/animation-discipline.md` · Impeccable (Apache-2.0) `animate.md`, v4.3.1 · Emil Kowalski's animation standards (MIT) for the per-control timings.

## What motion is for here

A project's card in FireCanvas shows a mockup in a frame with scripts disabled until its
picture is taken, and the default engine then photographs it with scripts running - so
anything that starts invisible and arrives later can be missing from the card. **The
finished state is the design.**
No entrance animations, no scroll reveals, no staggered lists, nothing that begins at
`opacity: 0`.

Hover, focus and active states are free: they are never part of the resting picture, so
they cost nothing and make the mockup feel real. Spend motion there.

## Timings

| Interaction                                             | Duration  |
| ------------------------------------------------------- | --------- |
| Hover, focus ring, toggle                               | 90-150ms  |
| Press feedback                                          | 90-120ms  |
| Small state change: accordion, tab, inline validation   | 160-240ms |
| Overlay: menu, dialog, drawer, tooltip                  | 200-320ms |
| Large layout change (rare, and only if it stays smooth) | 320-500ms |

Exits run about 25% faster than entrances. Anything a user triggers a hundred times a day
belongs at the short end - or gets no animation at all. Past 500ms in product UI, motion
reads as latency.

## Easing

```css
--ease-out: cubic-bezier(0.16, 1, 0.3, 1); /* things arriving, and most UI */
--ease-in-out: cubic-bezier(
  0.65,
  0,
  0.35,
  1
); /* toggles that go there and back */
```

Never `linear` for UI - it reads robotic. Avoid `ease-in` for anything a user is waiting
on: a slow start feels like lag. Curves handle opacity, colour and anything moving between
two known values; springs suit position, scale and gesture-driven motion, and a spring that
does not settle quickly reads as jelly. Bounce and elastic are a deliberate personality
choice, not a default.

Set `transform-origin` explicitly on anything that scales - a dropdown grows from the
corner nearest its trigger, a modal from centre.

## Rules that prevent jank

- Never `transition: all`. Name the properties.
- Animate `transform` and `opacity`, plus bounded `filter`, `backdrop-filter`, `clip-path`
  or `box-shadow` when the effect is the point. Avoid animating `width`, `height`, `top`,
  `left` or margins; expand a section with `grid-template-rows: 0fr → 1fr`.
- Animations must be interruptible - a new state wins immediately.
- Nothing loops forever on a marketing page. Anything moving for more than five seconds
  needs a way to stop it (WCAG 2.2.2, Level A).
- No flashing faster than three times per second (WCAG 2.3.1, Level A).

## Reduced motion

Every animation that moves, scales or rotates needs a `prefers-reduced-motion: reduce`
path. Strip movement on an axis; keep opacity and colour transitions so feedback survives.

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

## Check

- The page is complete and legible with JavaScript off and nothing animated.
- Every transition serves feedback, continuity or hierarchy. If removing it costs nothing,
  remove it.
- Timings are consistent between similar controls; no 200ms here and 400ms there.

# Modern CSS worth using

> Sources: browser status from web.dev Baseline and the webstatus.dev feature API, checked September 2026 · WebKit and Chrome release notes for the per-engine versions.

A mockup opens in whatever browser the reader has. Use the modern toolbox where it is
interoperable, and treat the rest as enhancement that degrades to something still correct.

## Safe - interoperable across current Chrome, Safari and Firefox

```
nesting · @layer · @scope · :has() · :is() :where() · :user-invalid · :open
container queries (size) · @container style(--x: y)
color-mix() · light-dark() · oklch(from var(--c) l c h) · contrast-color()
popover + <button commandfor command="show-modal|toggle-popover|close"> · <dialog> · inert
@starting-style + transition-behavior: allow-discrete
field-sizing: content · text-wrap: balance · scrollbar-gutter: stable
sibling-index() / sibling-count() · @property · shape() in clip-path
dvh / svh / lvh · env(safe-area-inset-*) · scroll-snap · aspect-ratio
prefers-reduced-motion · prefers-contrast · forced-colors · scripting
text-box: trim-both cap alphabetic
```

Expanding a section: animate `grid-template-rows: 0fr → 1fr`. It works everywhere and does
not fight the layout.

## Enhancement - must still work without it

```
anchor positioning (position-anchor / position-area / @position-try)  → element must sit
    sensibly unanchored; implementations still differ between engines
@view-transition { navigation: auto }                                 → no Firefox; a plain
    navigation is a fine fallback
animation-timeline: scroll() / view()                                 → no Firefox; wrap in
    @supports, and never hide content behind it
text-wrap: pretty                                                     → no Firefox
dialog closedby="any"                                                 → add a backdrop-click
    handler as well
appearance: base-select                                               → inside @supports
corner-shape: squircle                                                → on top of border-radius
interpolate-size: allow-keywords / calc-size()                        → Chrome only
```

## Avoid for now - one engine only

`if()` · `@function` · typed `attr()` for layout · `reading-flow` ·
`::scroll-marker` / `::scroll-button` · `@container scroll-state()` · `interactivity: inert`

## Two habits worth keeping

- Declare `color-scheme: light dark` and a `<meta name="theme-color">` so the browser chrome
  and form controls match the page.
- Put the fallback first and the enhancement second, so a browser that ignores the second
  line still renders a finished design.

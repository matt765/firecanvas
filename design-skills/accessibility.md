# Accessibility

> Sources: W3C WCAG 2.2 (AA is the target; ratified as ISO/IEC 40500:2025) · Open Design (Apache-2.0) `craft/accessibility-baseline.md`, trimmed to what changes markup · ARIA Authoring Practices Guide.

Target WCAG 2.2 level AA. Everything below is what that means in markup and CSS; it is a
floor, and meeting it costs almost nothing while you are designing anyway.

## Contrast

| Content                                   | Minimum |
| ----------------------------------------- | ------- |
| Body text, placeholders                   | 4.5:1   |
| Large text - 24px, or 18.5px bold         | 3:1     |
| Controls, icons, focus rings, chart marks | 3:1     |

Exactly 4.5:1 passes; 4.49:1 does not. "Large" means 18pt, which is 24px - 18px regular
text still needs 4.5:1. Never use colour as the only signal: pair it with text, an icon or
a position.

## Focus and keyboard

- Visible focus on every interactive element: `:focus-visible`, 2px, offset, 3:1 contrast
  against its surroundings.
- Keep an `outline` in the focus style - Windows forced-colors mode discards `box-shadow`.
- Tab order follows reading order. No positive `tabindex`. Fix the DOM instead.
- Escape closes overlays and returns focus to whatever opened them.
- A skip link to the main content, as the first focusable element.
- `<button>` for actions, `<a href>` for navigation. A `<div>` with a click handler is
  unreachable; an `<a>` without `href` is not a link.

## Structure

- One `<h1>`, then no skipped levels. Visual size and heading level are independent.
- Landmarks: `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`.
- `<html lang="…">` always, and `lang` on any subtree in another language.
- Images: `alt` describing the information, `alt=""` when decorative. Icon-only buttons get
  an `aria-label`. Charts get a text alternative that states the finding.

## Touch targets

24×24px is the AA floor (SC 2.5.8); 44×44px is the AAA bar and the platform norm on
mobile. Below 24px, the exception you are relying on is spacing: a 24px exclusion circle
around the target must not touch its neighbours.

## Motion, transparency, contrast preferences

```css
@media (prefers-reduced-motion: reduce) {
  /* strip movement, keep fades */
}
@media (prefers-contrast: more) {
  /* stronger borders and text */
}
@media (forced-colors: active) {
  /* keep outlines, don't rely on shadow */
}
```

Glass and blur need a solid enough backing to keep 4.5:1 under text on their own -
`prefers-reduced-transparency` is not supported widely enough to be the safety net.

## ARIA, sparingly

Native elements first: `<button>`, `<dialog>`, `<details>`, `<select>` come with
keyboard behaviour and roles for free. Reach for ARIA only when no native element fits, and
then copy an APG pattern rather than inventing one. Pages using ARIA measurably average
_more_ accessibility errors than pages without it - the tool is sharp in both directions.

Live regions must exist in the DOM before content is injected: `role="status"` for polite
updates, `role="alert"` for errors that appear without focus moving.

## The five that catch most of it

1. Every input has a visible label.
2. Nothing communicates by colour alone.
3. Focus is always visible and never trapped except in a modal.
4. Every image has intentional alt text.
5. The page works at 200% zoom and at 360px wide.

/** The app's own tokens, so an export is the same canvas in a single file. */
export const STYLE = `
:root {
  color-scheme: dark;
  --bg: oklch(0.16 0.005 270);
  --bg-elev: oklch(0.2 0.007 270);
  --bg-hover: oklch(0.24 0.009 270);
  --border: oklch(0.3 0.01 270);
  --border-hover: oklch(0.42 0.012 270);
  --text: oklch(0.95 0.005 270);
  --text-muted: oklch(0.65 0.01 270);
  --accent: oklch(0.72 0.18 35);
  --accent-contrast: oklch(0.15 0.005 270);
  --canvas-bg: oklch(0.16 0.005 270);
  --canvas-dot: oklch(0.245 0.005 270);
  --canvas-grid-line: oklch(0.185 0.005 270);
  --radius-md: 0.625rem;
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --font-sans: "Outfit", system-ui, -apple-system, "Segoe UI", sans-serif;
}
:root[data-theme="light"] {
  color-scheme: light;
  --bg: oklch(0.98 0.003 270);
  --bg-elev: oklch(1 0 0);
  --bg-hover: oklch(0.95 0.006 270);
  --border: oklch(0.88 0.008 270);
  --border-hover: oklch(0.78 0.01 270);
  --text: oklch(0.24 0.012 270);
  --text-muted: oklch(0.5 0.015 270);
  --accent: oklch(0.53 0.19 35);
  --accent-contrast: oklch(1 0 0);
  --canvas-bg: oklch(0.963 0.004 270);
  --canvas-dot: oklch(0.82 0.008 270);
  --canvas-grid-line: oklch(0.932 0.005 270);
}
:root[data-font="alternative"] {
  --font-sans: "DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
}

/**
 * Switching themes would otherwise animate every transitioned colour at once,
 * which reads as a flash of wrong colours rather than a change of theme.
 */
:root.theme-switching *,
:root.theme-switching *::before,
:root.theme-switching *::after {
  transition: none !important;
}
/** Let through the freeze above, or the pill would snap across mid-swap. */
:root.theme-switching .tt-seg-pill {
  transition: transform 200ms ease !important;
}

*, *::before, *::after { box-sizing: border-box; }
html, body { block-size: 100%; }
body {
  margin: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-sans);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  block-size: 3.5rem;
  padding: 0 var(--space-4);
  background: var(--bg-elev);
  border-block-end: 1px solid var(--border);
  flex-shrink: 0;
}
.toolbar h1 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tools {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.tools button {
  cursor: pointer;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: inherit;
  font: inherit;
  padding: var(--space-1) var(--space-3);
  font-size: 0.875rem;
  min-block-size: 40px;
  min-inline-size: 40px;
  transition: background 120ms ease, border-color 120ms ease;
}
.icon-btn { display: inline-grid; place-items: center; }
.icon-btn svg { display: block; }
@media (hover: hover) {
  .tools button:hover {
    background: var(--bg-hover);
    border-color: var(--border-hover);
  }
}
.zoom-display {
  color: var(--text-muted);
  font-size: 0.9375rem;
  min-inline-size: 3.5rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/**
 * Held above the shared button rule on purpose: the pill is placed against the
 * control's own padding box, so the roomier button padding would slide it off
 * the cell it is meant to sit behind.
 */
.tools button.tt-seg {
  position: relative;
  display: flex;
  align-items: center;
  padding: 2px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--border);
  min-block-size: 0;
  min-inline-size: 0;
}
.tt-seg-pill {
  position: absolute;
  left: 2px;
  top: 2px;
  inline-size: 30px;
  block-size: 26px;
  border-radius: 999px;
  background: var(--accent);
  transform: translateX(30px);
  transition: transform 200ms ease;
}
:root[data-theme="light"] .tt-seg-pill { transform: translateX(0); }
.tt-seg-cell {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  inline-size: 30px;
  block-size: 26px;
  color: var(--text-muted);
}
.tt-seg-cell[data-cell="dark"] { color: var(--accent-contrast); }
:root[data-theme="light"] .tt-seg-cell[data-cell="dark"] { color: var(--text-muted); }
:root[data-theme="light"] .tt-seg-cell[data-cell="light"] { color: var(--accent-contrast); }
@media (hover: hover) {
  .tools button.tt-seg:hover { background: var(--bg); border-color: var(--border-hover); }
}
.sr-only {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.canvas-wrap {
  position: relative;
  flex: 1;
  min-block-size: 0;
  overflow: hidden;
  overflow: clip;
  cursor: grab;
  touch-action: none;
  user-select: none;
  background:
    radial-gradient(circle, var(--canvas-dot) 1px, transparent 1px)
    var(--canvas-bg);
  background-size: 1.5rem 1.5rem;
}
:root[data-bg-pattern="grid"] .canvas-wrap {
  background:
    linear-gradient(var(--canvas-grid-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--canvas-grid-line) 1px, transparent 1px)
    var(--canvas-bg);
  background-size: 1.5rem 1.5rem;
}
:root[data-bg-pattern="none"] .canvas-wrap { background: var(--canvas-bg); }
.canvas-wrap.dragging { cursor: grabbing; }
.canvas-stage { position: absolute; top: 0; left: 0; transform-origin: 0 0; }

.variant {
  position: absolute;
  top: 0;
  left: 0;
  inline-size: max-content;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.variant-label {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.875rem 1.25rem;
  background: var(--bg-elev);
  border-block-end: 1px solid var(--border);
  font-size: 1.0625rem;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--text);
}
.variant-num { color: var(--text-muted); font-weight: 600; }
.variant iframe {
  display: block;
  margin-inline: auto;
  border: 0;
  background: white;
  pointer-events: none;
  opacity: 0;
  transition: opacity 160ms ease;
}
.variant iframe[data-ready] { opacity: 1; }
.variant-crop[data-crop] {
  margin-inline: auto;
  overflow-y: scroll;
  overscroll-behavior: contain;
}
.variant-crop[data-crop][data-no-scroll] { overflow-y: hidden; }
`;

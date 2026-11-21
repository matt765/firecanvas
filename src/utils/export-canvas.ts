import { SCRIPT } from "@/utils/export-canvas-script";
import { STYLE } from "@/utils/export-canvas-style";
import { escapeHtml } from "@/utils/html";

export interface ExportTile {
  name: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The window a fixed height shows of the page, or 0 for the whole page. */
  crop: number;
  /** One screen of the variant; without it the default reference height. */
  screen?: number;
  html: string;
}

/** The look picked in the app's settings, carried over into the file. */
export interface ExportAppearance {
  theme: "dark" | "light" | "system";
  font: "default" | "alternative";
  pattern: "default" | "grid" | "none";
}

export interface ExportCanvas {
  name: string;
  tiles: ExportTile[];
  /** Free placement keeps every tile where it is; otherwise rows of `perRow`. */
  free: boolean;
  perRow: number;
  cropScroll: boolean;
  appearance: ExportAppearance;
}

export const readAppearance = (body: unknown): ExportAppearance => {
  const raw =
    body && typeof body === "object"
      ? ((body as Record<string, unknown>).appearance as
          Record<string, unknown> | undefined)
      : undefined;
  const theme = raw?.theme;
  const pattern = raw?.pattern;
  return {
    theme: theme === "light" || theme === "system" ? theme : "dark",
    font: raw?.font === "alternative" ? "alternative" : "default",
    pattern: pattern === "grid" || pattern === "none" ? pattern : "default",
  };
};

const FONT_IMPORTS: Record<ExportAppearance["font"], string> = {
  default:
    '@import url("https://fonts.googleapis.com/css2?family=Outfit:wght@100..900&display=swap");',
  alternative:
    '@import url("https://fonts.googleapis.com/css2?family=DM+Sans:wght@100..900&display=swap");',
};

/**
 * The payload rides inside a script tag, so a variant carrying the closing
 * sequence of one would end the tag early. Escaping the angle bracket keeps
 * the JSON valid and makes that impossible.
 */
const payload = (value: unknown): string => {
  return JSON.stringify(value).replace(/</g, "\\u003c");
};

const MINUS_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
const PLUS_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const SUN_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
const MOON_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

/**
 * A standalone twin of the canvas. Tiles arrive placed by the server from
 * what the canvas showed; the file then measures every page as it loads and
 * packs the rows again, since a browser that never opened the canvas has no
 * heights to send. Nothing in it can be edited - only moved around and themed.
 */
export const buildCanvasExport = (canvas: ExportCanvas): string => {
  const tiles = canvas.tiles.map((tile) => ({
    n: String(tile.index + 1).padStart(2, "0"),
    name: tile.name,
    x: Math.round(tile.x),
    y: Math.round(tile.y),
    w: Math.round(tile.width),
    h: Math.round(tile.height),
    crop: Math.round(tile.crop),
    screen: tile.screen,
    html: tile.html,
  }));
  const title = escapeHtml(canvas.name);
  const { theme, font, pattern } = canvas.appearance;
  const attributes = [
    theme === "light" ? ' data-theme="light"' : "",
    font === "alternative" ? ' data-font="alternative"' : "",
    pattern !== "default" ? ` data-bg-pattern="${pattern}"` : "",
  ].join("");
  const systemTheme =
    theme === "system"
      ? '<script>if (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches) document.documentElement.dataset.theme = "light";</script>\n'
      : "";
  const data = {
    free: canvas.free,
    perRow: canvas.perRow,
    cropScroll: canvas.cropScroll,
    theme,
    tiles,
  };

  return `<!doctype html>
<html lang="en"${attributes}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="format-detection" content="telephone=no" />
<meta name="theme-color" content="" />
<title>${title}</title>
${systemTheme}<style>${FONT_IMPORTS[font]}${STYLE}</style>
</head>
<body>
<div class="toolbar">
  <h1>${title}</h1>
  <div class="tools">
    <button type="button" id="zoom-out" class="icon-btn" aria-label="Zoom out">${MINUS_ICON}</button>
    <span class="zoom-display" id="zoom-display">100%</span>
    <button type="button" id="zoom-in" class="icon-btn" aria-label="Zoom in">${PLUS_ICON}</button>
    <button type="button" id="theme" class="tt-seg" title="Switch to light theme">
      <span class="tt-seg-pill" aria-hidden="true"></span>
      <span class="tt-seg-cell" data-cell="light">${SUN_ICON}</span>
      <span class="tt-seg-cell" data-cell="dark">${MOON_ICON}</span>
      <span class="sr-only">Switch theme</span>
    </button>
  </div>
</div>
<div class="canvas-wrap" id="canvas-wrap"><div class="canvas-stage" id="canvas-stage"></div></div>
<script id="fc-tiles" type="application/json">${payload(data)}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
};

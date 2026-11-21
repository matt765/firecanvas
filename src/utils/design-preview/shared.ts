import type { Roles } from "@/utils/design-roles";
import type { ComponentTokens, TypeLevel } from "@/utils/design-tokens";
import type { FontNote, FontPlan } from "@/utils/font-substitutes";

/** The width the preview is drawn for, the same a web variant has by default. */
export const PREVIEW_WIDTH = 1440;

export const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ] as string,
  );

/** Every value here has passed the checks in design-tokens.ts before it is joined in. */
export const typeCss = (plan: FontPlan, level?: TypeLevel): string => {
  if (!level) return `font-family: ${plan.stack()};`;
  return [
    `font-family: ${plan.stack(level)}`,
    `font-size: ${level.size}`,
    level.weight ? `font-weight: ${level.weight}` : "",
    level.lineHeight ? `line-height: ${level.lineHeight}` : "",
    level.letterSpacing ? `letter-spacing: ${level.letterSpacing}` : "",
    level.features ? `font-feature-settings: ${level.features}` : "",
  ]
    .filter(Boolean)
    .join("; ")
    .concat(";");
};

export const rolesCss = (roles: Roles): string => `
:root {
  --bg: ${roles.bg};
  --surface: ${roles.surface};
  --ink: ${roles.ink};
  --muted: ${roles.muted};
  --line: ${roles.line};
  --primary: ${roles.primary};
  --on-primary: ${roles.onPrimary};
  --strong: ${roles.strong};
  --on-strong: ${roles.onStrong};
}`;

export const buttonCss = (
  selector: string,
  component: ComponentTokens,
  fallback: { bg: string; ink: string; border: string },
  plan: FontPlan,
): string => `
${selector} {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid ${fallback.border};
  border-radius: ${component.rounded ?? "8px"};
  padding: ${component.padding ?? "10px 18px"};
  background: ${component.backgroundColor ?? fallback.bg};
  color: ${component.textColor ?? fallback.ink};
  ${component.typography ? typeCss(plan, component.typography) : "font-weight: 500;"}
  line-height: 1;
  white-space: nowrap;
}`;

const KIND_TEXT: Record<FontNote["kind"], (note: FontNote) => string> = {
  google: () => "loaded from Google Fonts",
  substitute: (note) => `proprietary, shown in ${note.shown} from Google Fonts`,
  system: () => "a system font",
  missing: () => "not available, shown in your system font",
};

export const fontNotesHtml = (notes: FontNote[]): string =>
  notes.length === 0
    ? `<p class="font-note">No typeface is named, so your system font is shown.</p>`
    : notes
        .map(
          (note) =>
            `<p class="font-note"><strong>${escapeHtml(note.declared)}</strong> ${escapeHtml(
              KIND_TEXT[note.kind](note),
            )}</p>`,
        )
        .join("\n");

export const page = (
  title: string,
  plan: FontPlan,
  css: string,
  body: string,
): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
${plan.imports.map((url) => `@import url("${url}");`).join("\n")}
* { box-sizing: border-box; }
html, body { margin: 0; }
h1, h2, h3, p { margin: 0; }
.eyebrow {
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.font-note { color: var(--muted); font-size: 13px; }
.font-note strong { color: var(--ink); font-weight: 600; }
.mono { font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: var(--muted); }
${css}
</style>
</head>
<body>
${body}
</body>
</html>
`;

/** Shown in place of a preview when the file gives nothing to draw. */
export const messagePage = (
  title: string,
  text: string,
): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
html, body { margin: 0; block-size: 100%; }
body {
  display: grid;
  place-items: center;
  padding: 48px;
  background: #f6f6f4;
  color: #3a3a38;
  font: 16px/1.5 system-ui, sans-serif;
  text-align: center;
}
</style>
</head>
<body><p>${escapeHtml(text)}</p></body>
</html>
`;

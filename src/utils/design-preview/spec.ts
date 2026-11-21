import {
  buttonCss,
  escapeHtml,
  fontNotesHtml,
  page,
  rolesCss,
  typeCss,
} from "@/utils/design-preview/shared";
import { readableOn, type Roles, type SamplePicks } from "@/utils/design-roles";
import type { DesignTokens } from "@/utils/design-tokens";
import type { FontPlan } from "@/utils/font-substitutes";

/** The sheet lists raw values, so a file whose colours could not be read by name gets a plain page. */
const NEUTRAL: Roles = {
  bg: "#ffffff",
  surface: "#f5f5f4",
  ink: "#1c1c1a",
  muted: "#6b6b66",
  line: "#e4e4e0",
  primary: "#1c1c1a",
  onPrimary: "#ffffff",
  strong: "#1c1c1a",
  onStrong: "#ffffff",
};

const section = (title: string, count: number, inner: string): string =>
  inner
    ? `<section><span class="eyebrow">${escapeHtml(title)} · ${count}</span>${inner}</section>`
    : "";

export const renderSpec = (
  name: string,
  description: string,
  tokens: DesignTokens,
  picks: SamplePicks,
  plan: FontPlan,
): string => {
  const roles = picks.confident ? picks.roles : NEUTRAL;

  const colors = tokens.colors
    .map(
      ([key, value]) => `<div class="sw">
  <div class="chip" style="background:${value};color:${readableOn(value)}">${escapeHtml(value)}</div>
  <div class="sw-name">${escapeHtml(key)}</div>
</div>`,
    )
    .join("\n");

  const types = tokens.typography
    .map(
      (level) => `<div class="tr">
  <div class="tr-sample" style="${typeCss(plan, level)}">The quick brown fox jumps over the lazy dog</div>
  <div class="mono">${escapeHtml(level.name)} · ${escapeHtml(level.size)}${level.weight ? ` / ${escapeHtml(level.weight)}` : ""}${level.lineHeight ? ` · ${escapeHtml(level.lineHeight)}` : ""}${level.letterSpacing ? ` · ${escapeHtml(level.letterSpacing)}` : ""}</div>
</div>`,
    )
    .join("\n");

  const radii = tokens.rounded
    .map(
      ([key, value]) =>
        `<div class="rd"><div class="rd-box" style="border-radius:${value}"></div><span class="mono">${escapeHtml(key)} · ${escapeHtml(value)}</span></div>`,
    )
    .join("\n");

  const spaces = tokens.spacing
    .map(
      ([key, value]) =>
        `<div class="sp"><span class="mono">${escapeHtml(key)}</span><div class="sp-bar" style="inline-size:min(100%, ${/^[\d.]+$/.test(value) ? `${value}px` : value})"></div><span class="mono">${escapeHtml(value)}</span></div>`,
    )
    .join("\n");

  const hasComponents = tokens.components.length > 0;
  const bench = hasComponents
    ? `<div class="bench">
  <span class="btn-primary">Primary button</span>
  <span class="btn-secondary">Secondary button</span>
  <span class="input">Text input</span>
</div>
<div class="names">${tokens.components
        .map(([key]) => `<span class="mono">${escapeHtml(key)}</span>`)
        .join("")}</div>`
    : "";

  const css = `
${rolesCss(roles)}
body { background: var(--bg); color: var(--ink); ${typeCss(plan, picks.body)} }
.sheet { max-inline-size: 1180px; margin: 0 auto; padding: 64px 64px 96px; }
header { display: grid; gap: 14px; padding-block-end: 36px; border-block-end: 1px solid var(--line); }
header h1 { ${typeCss(plan, picks.display)} }
header p { color: var(--muted); max-inline-size: 70ch; }
section { display: grid; gap: 18px; padding-block: 36px; border-block-end: 1px solid var(--line); }
.grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; }
.chip { block-size: 80px; border-radius: 10px; border: 1px solid var(--line); padding: 10px; display: flex; align-items: flex-end; font-family: ui-monospace, Consolas, monospace; font-size: 12px; overflow-wrap: anywhere; }
.sw-name { margin-block-start: 6px; color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
.tr { display: grid; gap: 6px; padding-block: 12px; border-block-end: 1px dashed var(--line); }
.tr-sample { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rds { display: flex; flex-wrap: wrap; gap: 24px; }
.rd { display: grid; gap: 8px; justify-items: start; }
.rd-box { inline-size: 96px; block-size: 64px; background: var(--surface); border: 1px solid var(--line); }
.sp { display: grid; grid-template-columns: 120px 1fr 80px; align-items: center; gap: 16px; }
.sp-bar { block-size: 10px; border-radius: 5px; background: var(--primary); }
.bench { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
.names { display: flex; flex-wrap: wrap; gap: 8px 16px; }
.input { display: inline-block; min-inline-size: 260px; padding: ${picks.input.padding ?? "10px 14px"}; border: 1px solid var(--line); border-radius: ${picks.input.rounded ?? "8px"}; color: var(--muted); }
${buttonCss(".btn-primary", picks.buttonPrimary, { bg: roles.primary, ink: roles.onPrimary, border: "transparent" }, plan)}
${buttonCss(".btn-secondary", picks.buttonSecondary, { bg: roles.bg, ink: roles.ink, border: roles.line }, plan)}
.fonts { display: grid; gap: 4px; }
@media (max-width: 900px) {
  .sheet { padding: 32px 20px 56px; }
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}`;

  const body = `<div class="sheet">
<header>
  <span class="eyebrow">Design system · DESIGN.md</span>
  <h1>${escapeHtml(name)}</h1>
  ${description ? `<p>${escapeHtml(description)}</p>` : ""}
  <div class="fonts">${fontNotesHtml(plan.notes)}</div>
  ${tokens.fromTokens ? "" : `<p class="font-note">This file has no readable token block, so only the colours written in its text are shown.</p>`}
</header>
${section("Colors", tokens.colors.length, colors ? `<div class="grid">${colors}</div>` : "")}
${section("Typography", tokens.typography.length, types ? `<div>${types}</div>` : "")}
${section("Rounded", tokens.rounded.length, radii ? `<div class="rds">${radii}</div>` : "")}
${section("Spacing", tokens.spacing.length, spaces ? `<div>${spaces}</div>` : "")}
${section("Components", tokens.components.length, bench)}
</div>`;

  return page(`${name}: spec sheet`, plan, css, body);
};

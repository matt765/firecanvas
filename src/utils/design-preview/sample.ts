import {
  buttonCss,
  escapeHtml,
  fontNotesHtml,
  page,
  rolesCss,
  typeCss,
} from "@/utils/design-preview/shared";
import type { SamplePicks } from "@/utils/design-roles";
import type { DesignTokens } from "@/utils/design-tokens";
import type { FontPlan } from "@/utils/font-substitutes";

/** A card a picture fills edge to edge says 0; this one holds text, which needs room. */
const cardPadding = (padding?: string): string =>
  padding && !/^0(?:px|r?em)?$/.test(padding.trim()) ? padding : "28px";

/**
 * A small page put together from nothing but the file's tokens. The copy is
 * filler that names the token each part is set in, so the page reads as a
 * demonstration rather than as a brand's real site.
 */
export const renderSample = (
  name: string,
  tokens: DesignTokens,
  picks: SamplePicks,
  plan: FontPlan,
): string => {
  const { roles } = picks;
  const card = picks.card;
  const featured = picks.featured;
  const strip = tokens.colors
    .slice(0, 16)
    .map(
      ([key, value]) =>
        `<span style="background:${value}" title="${escapeHtml(key)}"></span>`,
    )
    .join("");

  const css = `
${rolesCss(roles)}
body { background: var(--bg); color: var(--ink); ${typeCss(plan, picks.body)} }
.nav { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 20px 64px; border-block-end: 1px solid var(--line); }
.logo { display: flex; align-items: center; gap: 10px; font-weight: 600; }
.logo i { inline-size: 22px; block-size: 22px; border-radius: 6px; background: var(--primary); }
.links { display: flex; gap: 32px; color: var(--muted); }
.wrap { max-inline-size: 1180px; margin: 0 auto; padding-inline: 64px; }
.hero { padding-block: 96px 72px; display: grid; gap: 24px; justify-items: start; }
.hero h1 { ${typeCss(plan, picks.display)} max-inline-size: 16ch; }
.hero p { color: ${picks.bodyInk}; max-inline-size: 56ch; font-size: 18px; }
.row { display: flex; flex-wrap: wrap; gap: 12px; }
.tag { display: inline-block; padding: 4px 12px; border-radius: 9999px; border: 1px solid var(--line); color: var(--muted); font-size: 13px; }
${buttonCss(".btn-primary", picks.buttonPrimary, { bg: roles.primary, ink: roles.onPrimary, border: "transparent" }, plan)}
${buttonCss(".btn-secondary", picks.buttonSecondary, { bg: roles.bg, ink: roles.ink, border: roles.line }, plan)}
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; padding-block-end: 72px; }
.card { display: grid; gap: 12px; align-content: start; padding: ${cardPadding(card.padding)}; border: 1px solid var(--line); border-radius: ${card.rounded ?? "12px"}; background: ${card.backgroundColor ?? "var(--surface)"}; color: ${card.textColor ?? "var(--ink)"}; }
.card h3 { ${typeCss(plan, picks.heading)} }
.card p { opacity: 0.75; }
.card.featured { background: ${featured.backgroundColor ?? "var(--strong)"}; color: ${featured.textColor ?? "var(--on-strong)"}; border-color: transparent; }
.signup { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; padding: 24px; margin-block-end: 72px; border: 1px solid var(--line); border-radius: ${card.rounded ?? "12px"}; }
.input { display: block; padding: ${picks.input.padding ?? "12px 14px"}; border: 1px solid var(--line); border-radius: ${picks.input.rounded ?? "8px"}; background: ${picks.input.backgroundColor ?? "var(--bg)"}; color: var(--muted); }
.palette { display: grid; gap: 12px; padding-block-end: 56px; }
.strip { display: flex; block-size: 48px; border-radius: 10px; overflow: hidden; border: 1px solid var(--line); }
.strip span { flex: 1; }
footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; padding: 28px 64px; border-block-start: 1px solid var(--line); color: var(--muted); font-size: 13px; }
.fonts { display: grid; gap: 4px; }
@media (max-width: 900px) {
  .nav, footer { padding-inline: 20px; }
  .links { display: none; }
  .wrap { padding-inline: 20px; }
  .hero { padding-block: 56px 40px; }
  .cards { grid-template-columns: 1fr; }
  .signup { grid-template-columns: 1fr; }
}`;

  const body = `
<nav class="nav">
  <span class="logo"><i></i>${escapeHtml(name)}</span>
  <span class="links"><span>Product</span><span>Pricing</span><span>Docs</span></span>
  <span class="btn-primary">Get started</span>
</nav>
<main class="wrap">
  <section class="hero">
    <span class="tag">Sample page, built only from DESIGN.md</span>
    <h1>A headline set in ${escapeHtml(picks.display?.name ?? "the display level")}</h1>
    <p>Every colour, size, corner and button on this page comes from the tokens of the file. The copy is filler; the system is real.</p>
    <div class="row">
      <span class="btn-primary">Primary action</span>
      <span class="btn-secondary">Secondary action</span>
    </div>
  </section>
  <section class="cards">
    <div class="card"><h3>Card title</h3><p>A card on the surface colour, with the radius and padding the system gives its cards.</p></div>
    <div class="card"><h3>Second card</h3><p>Body copy in ${escapeHtml(picks.body?.name ?? "the body level")}, with a muted line underneath.</p></div>
    <div class="card featured"><h3>Featured</h3><p>The strong surface the system uses for a highlighted tier.</p></div>
  </section>
  <section class="signup">
    <span class="input">you@example.com</span>
    <span class="btn-primary">Subscribe</span>
  </section>
  <section class="palette">
    <span class="eyebrow">Colours in the file</span>
    <div class="strip">${strip}</div>
  </section>
</main>
<footer>
  <div class="fonts">${fontNotesHtml(plan.notes)}</div>
  <span>${escapeHtml(name)} · sample page</span>
</footer>`;

  return page(`${name}: sample page`, plan, css, body);
};

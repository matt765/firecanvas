/**
 * Reading a `DESIGN.md`. The catalog carries two shapes of the same document:
 * most files open with a YAML block of tokens, the rest are prose alone. Every
 * reader below takes the block when it is there and falls back to the prose.
 */

const MAX_SWATCHES = 8;
const MAX_BLURB = 170;

const HEX = /#[0-9a-fA-F]{6}\b/g;

/** A top-level key of the opening block, which ends the one before it. */
const TOP_KEY = /^[a-z][a-zA-Z-]*:/gm;

const block = (text: string, key: string): string => {
  const start = text.search(new RegExp(`^${key}:[ \t]*$`, "m"));
  if (start === -1) return "";
  TOP_KEY.lastIndex = start + key.length + 1;
  const next = TOP_KEY.exec(text);
  TOP_KEY.lastIndex = 0;
  return text.slice(start, next ? next.index : text.length);
};

/** Everything after `key:` up to the next top-level key, folded to one line. */
const value = (text: string, key: string): string => {
  const at = text.search(new RegExp(`^${key}:[ \t]*\\S`, "m"));
  if (at === -1) return "";
  TOP_KEY.lastIndex = at + key.length + 1;
  const next = TOP_KEY.exec(text);
  TOP_KEY.lastIndex = 0;
  return unquote(
    text
      .slice(at + key.length + 1, next ? next.index : text.length)
      .replace(/\s+/g, " ")
      .trim(),
  );
};

const unquote = (text: string): string =>
  text.replace(/^["']/, "").replace(/["']$/, "").trim();

const firstSentence = (text: string): string => {
  if (!text) return "";
  const stop = /[.!?](\s|$)/.exec(text.slice(0, MAX_BLURB + 40));
  if (stop && stop.index > 20) return text.slice(0, stop.index + 1);
  if (text.length <= MAX_BLURB) return text;
  const cut = text.lastIndexOf(" ", MAX_BLURB);
  return `${text.slice(0, cut > 40 ? cut : MAX_BLURB)}…`;
};

/**
 * Catalog files whose own name is a spelling of the brand's that is not the
 * brand's, or carries a domain or a year. The grid shows the brand as it is
 * written, the way the catalog's own README lists it.
 */
const CATALOG_NAMES: Record<string, string> = {
  "bmw-m": "BMW M",
  "dell-1996": "Dell",
  "mistral-ai": "Mistral AI",
  "nintendo-2001": "Nintendo",
  "together-ai": "Together AI",
  sentry: "Sentry",
  shopify: "Shopify",
  slack: "Slack",
  spacex: "SpaceX",
  stripe: "Stripe",
  supabase: "Supabase",
  superhuman: "Superhuman",
  voltagent: "VoltAgent",
};

/** `Airbnb-design-analysis` or `Uber-Inspired` is the file's own label, not a thing to show. */
const LABEL = /(?:[-\s]+(?:inspired|design|analysis))+$/i;

export const readName = (text: string, id: string): string => {
  const known = Object.prototype.hasOwnProperty.call(CATALOG_NAMES, id);
  if (known) return CATALOG_NAMES[id];

  const line = /^name:[ \t]*(\S.*)$/m.exec(text);
  const named = unquote(line ? line[1].trim() : "").replace(LABEL, "");
  if (named) return named;

  const inspired = /^#\s+Design System Inspired by\s+(.+)$/m.exec(text);
  if (inspired) return inspired[1].trim();

  const heading = /^#\s+(.+)$/m.exec(text);
  return heading ? heading[1].trim() : id;
};

export const readDescription = (text: string): string => {
  /** `description: |` opens a block of lines; the marker is YAML, not prose. */
  const declared = value(text, "description").replace(/^[|>][-+]?\s*/, "");
  if (declared) return firstSentence(declared);

  const body = text.replace(/^#.*$/gm, "").replace(/^>.*$/gm, "");
  const para = /(^|\n)\s*([A-Z][^\n]{40,})/.exec(body);
  if (!para) return "";
  return firstSentence(
    para[2].replace(/[*`]/g, "").replace(/\s+/g, " ").trim(),
  );
};

/**
 * The look in a line. Most descriptions open with a formula, "An analysis of
 * X's design language", and say what the style is after the dash.
 */
export const readBlurb = (text: string): string => {
  const full = readDescription(text)
    .replace(/\s*\(?\{[^}]*\}\)?/g, "")
    .replace(/`/g, "");
  const dash = /\s[\u2014\u2013]\s/.exec(full);
  const rest = dash ? full.slice(dash.index + dash[0].length) : full;
  return rest ? rest[0].toUpperCase() + rest.slice(1) : "";
};

/**
 * The palette is what a tile can show honestly at that size, so the colours
 * are taken in the order the document introduces them: the brand's own first.
 */
export const readPalette = (text: string): string[] => {
  const declared = block(text, "colors");
  const found = (declared || text).match(HEX) ?? [];
  const seen: string[] = [];
  for (const hex of found) {
    const value = hex.toLowerCase();
    if (!seen.includes(value)) seen.push(value);
    if (seen.length === MAX_SWATCHES) break;
  }
  return seen;
};

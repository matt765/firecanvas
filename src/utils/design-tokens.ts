import { parse } from "yaml";

/** A larger file is not read at all: the biggest one in the catalog is under 40 KB. */
export const MAX_DESIGN_BYTES = 1024 * 1024;

export interface TypeLevel {
  name: string;
  families: string[];
  size: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
  features: string;
}

export interface ComponentTokens {
  backgroundColor?: string;
  textColor?: string;
  rounded?: string;
  padding?: string;
  typography?: TypeLevel;
}

export interface DesignTokens {
  colors: [string, string][];
  typography: TypeLevel[];
  rounded: [string, string][];
  spacing: [string, string][];
  components: [string, ComponentTokens][];
  /** False when nothing came from a YAML block and the colours were read out of the prose. */
  fromTokens: boolean;
}

type Tree = Record<string, unknown>;

/** A broken block is named once per file, not on every preview of it. */
const reported = new Set<string>();

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/**
 * Inside the brackets only what a colour function needs: no quote, colon,
 * semicolon or bracket, so a value cannot close the declaration it lands in.
 */
const COLOR_FUNCTION =
  /^(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch)\([0-9a-z.%\s,/+-]{1,80}\)$/i;
const NAMED_COLOR = /^[a-z]{3,24}$/i;
const DIMENSION = /^-?(?:\d+|\d*\.\d+)(?:px|em|rem)?$/;
const WEIGHT = /^(?:[1-9]\d{0,2}|1000|normal|bold)$/;
const FAMILY_STACK = /^[a-z0-9 ,'"_.-]{1,200}$/i;
const FAMILY_NAME = /^[a-z0-9 _.-]{1,60}$/i;
const FEATURE_TAG = /\b[a-z0-9]{4}\b/gi;
const REFERENCE = /^\{([a-z0-9._-]{1,120})\}$/i;
const HEX_IN_PROSE = /#[0-9a-fA-F]{6}\b/g;

const asText = (value: unknown): string | null => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
};

export const safeColor = (value: unknown): string | null => {
  const text = asText(value);
  if (!text) return null;
  return HEX.test(text) || COLOR_FUNCTION.test(text) || NAMED_COLOR.test(text)
    ? text
    : null;
};

export const safeDimension = (value: unknown): string | null => {
  const text = asText(value);
  return text && DIMENSION.test(text) ? text : null;
};

/** One to four dimensions, the way CSS padding takes them. */
const safePadding = (value: unknown): string | null => {
  const text = asText(value);
  if (!text) return null;
  const parts = text.split(/\s+/);
  if (parts.length > 4 || !parts.every((part) => DIMENSION.test(part))) {
    return null;
  }
  return parts.join(" ");
};

const safeFamilies = (value: unknown): string[] => {
  const text = asText(value);
  if (!text || !FAMILY_STACK.test(text)) return [];
  return text
    .split(",")
    .map((part) => part.trim().replace(/^["']+|["']+$/g, ""))
    .filter((part) => FAMILY_NAME.test(part));
};

const safeFeatures = (value: unknown): string => {
  const text = asText(value);
  if (!text) return "";
  const tags = text.match(FEATURE_TAG) ?? [];
  return tags.map((tag) => `"${tag.toLowerCase()}"`).join(", ");
};

const lookup = (tree: Tree, dotted: string): unknown =>
  dotted.split(".").reduce<unknown>((node, key) => {
    if (node && typeof node === "object" && !Array.isArray(node)) {
      return (node as Tree)[key];
    }
    return undefined;
  }, tree);

/** `{colors.primary}` points at another value; a chain of them is followed a few steps. */
const resolve = (tree: Tree, value: unknown, depth = 0): unknown => {
  if (typeof value !== "string" || depth > 5) return value;
  const ref = REFERENCE.exec(value.trim());
  if (!ref) return value;
  return resolve(tree, lookup(tree, ref[1]), depth + 1);
};

const entries = (value: unknown): [string, unknown][] =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value as Tree)
    : [];

const toLevel = (tree: Tree, name: string, raw: unknown): TypeLevel | null => {
  const value = resolve(tree, raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const level = value as Tree;
  const size = safeDimension(resolve(tree, level.fontSize));
  if (!size) return null;
  return {
    name,
    families: safeFamilies(resolve(tree, level.fontFamily)),
    size: /^[\d.]+$/.test(size) ? `${size}px` : size,
    weight: asText(resolve(tree, level.fontWeight))?.match(WEIGHT)?.[0] ?? "",
    lineHeight: safeDimension(resolve(tree, level.lineHeight)) ?? "",
    letterSpacing: safeDimension(resolve(tree, level.letterSpacing)) ?? "",
    features: safeFeatures(resolve(tree, level.fontFeature)),
  };
};

const toComponent = (tree: Tree, raw: unknown): ComponentTokens => {
  const part = (key: string) =>
    resolve(tree, (raw as Tree | null)?.[key] ?? undefined);
  const component: ComponentTokens = {};
  const background = safeColor(part("backgroundColor"));
  const text = safeColor(part("textColor"));
  const rounded = safeDimension(part("rounded"));
  const padding = safePadding(part("padding"));
  const typography = toLevel(tree, "component", part("typography"));
  if (background) component.backgroundColor = background;
  if (text) component.textColor = text;
  if (rounded) component.rounded = rounded;
  if (padding) component.padding = padding;
  if (typography) component.typography = typography;
  return component;
};

const PARSE_OPTIONS = { uniqueKeys: true, maxAliasCount: 100 };

/**
 * A top-level line whose plain value holds ": ", which YAML reads as a nested
 * mapping. Some catalog files write their description this way.
 */
const LOOSE_LINE = /^([^\s#][^:]*):[ \t]+([^'"|>{[&*!\s].*:\s.*)$/gm;

const quoteLooseLines = (source: string): string =>
  source.replace(
    LOOSE_LINE,
    (_, key: string, value: string) =>
      `${key}: '${value.trimEnd().replace(/'/g, "''")}'`,
  );

/** Retried once with loose lines quoted, so one sloppy line does not cost the whole block. */
const parseBlock = (source: string): unknown => {
  try {
    return parse(source, PARSE_OPTIONS);
  } catch (error) {
    const repaired = quoteLooseLines(source);
    if (repaired === source) throw error;
    return parse(repaired, PARSE_OPTIONS);
  }
};

/**
 * The blocks a DESIGN.md may carry its tokens in: the front matter, and fenced
 * yaml blocks inside the sections. Each top-level key counts once, first wins.
 */
const readBlocks = (text: string, label: string): Tree | null => {
  const sources: string[] = [];
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(
    text,
  );
  if (front) sources.push(front[1]);
  for (const match of text.matchAll(
    /^```ya?ml[ \t]*\r?\n([\s\S]*?)\r?\n```/gm,
  )) {
    sources.push(match[1]);
  }

  let tree: Tree | null = null;
  for (const source of sources) {
    try {
      const parsed = parseBlock(source);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        continue;
      }
      tree = tree ?? {};
      for (const [key, value] of Object.entries(parsed as Tree)) {
        if (!(key in tree)) tree[key] = value;
      }
    } catch (error) {
      if (!reported.has(label)) {
        reported.add(label);
        console.error(`Could not read a YAML block of ${label}:`, error);
      }
    }
  }
  return tree;
};

const fromProse = (text: string): DesignTokens => {
  const seen: string[] = [];
  for (const hex of text.match(HEX_IN_PROSE) ?? []) {
    const value = hex.toLowerCase();
    if (!seen.includes(value)) seen.push(value);
    if (seen.length === 24) break;
  }
  return {
    colors: seen.map((hex, at) => [`color-${at + 1}`, hex]),
    typography: [],
    rounded: [],
    spacing: [],
    components: [],
    fromTokens: false,
  };
};

/** Everything a preview shows, every value checked before it can reach a stylesheet. */
export const readDesignTokens = (text: string, label: string): DesignTokens => {
  const tree = readBlocks(text, label);
  if (!tree) return fromProse(text);

  const colors = entries(tree.colors)
    .map(([key, value]) => [key, safeColor(resolve(tree, value))] as const)
    .filter((pair): pair is [string, string] => pair[1] !== null);
  const typography = entries(tree.typography)
    .map(([key, value]) => toLevel(tree, key, value))
    .filter((level): level is TypeLevel => level !== null);
  const dimensions = (group: unknown) =>
    entries(group)
      .map(
        ([key, value]) => [key, safeDimension(resolve(tree, value))] as const,
      )
      .filter((pair): pair is [string, string] => pair[1] !== null);
  const components = entries(tree.components).map(
    ([key, value]) =>
      [key, toComponent(tree, value)] as [string, ComponentTokens],
  );

  if (colors.length === 0 && typography.length === 0) return fromProse(text);
  return {
    colors,
    typography,
    rounded: dimensions(tree.rounded),
    spacing: dimensions(tree.spacing),
    components,
    fromTokens: true,
  };
};

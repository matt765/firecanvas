import type {
  ComponentTokens,
  DesignTokens,
  TypeLevel,
} from "@/utils/design-tokens";

export interface Roles {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  onPrimary: string;
  strong: string;
  onStrong: string;
}

export interface SamplePicks {
  roles: Roles;
  /** The colour the file gives running text, readable on the page, or the ink. */
  bodyInk: string;
  /** False when the page, the text or the accent had to be guessed rather than named. */
  confident: boolean;
  display?: TypeLevel;
  heading?: TypeLevel;
  body?: TypeLevel;
  buttonPrimary: ComponentTokens;
  buttonSecondary: ComponentTokens;
  card: ComponentTokens;
  featured: ComponentTokens;
  input: ComponentTokens;
}

/** Names tried in order: an exact key first, then a key holding the name as one of its parts. */
const HINTS = {
  bg: ["canvas", "background", "bg", "page", "paper", "base", "neutral"],
  surface: ["surface-1", "canvas-soft", "surface", "card", "panel", "elevated"],
  ink: ["ink", "text", "on-surface", "on-background", "foreground", "fg"],
  muted: [
    "ink-mute",
    "ink-muted",
    "ink-subtle",
    "text-muted",
    "text-secondary",
    "ink-secondary",
    "muted",
    "subtle",
  ],
  line: ["hairline", "border", "divider", "line", "stroke", "outline"],
  primary: ["primary", "brand", "accent", "cta"],
  onPrimary: ["on-primary", "on-brand", "on-accent", "primary-foreground"],
  body: ["body", "text-body", "body-text"],
} as const;

/** Small grey text still has to be read: the line every muted colour must clear. */
const READABLE = 4.5;

const STATE_WORDS =
  /(?:^|-)(?:hover|pressed|press|active|focus|focused|disabled|subdued)(?:-|$)/;

type Role = keyof typeof HINTS;

const findByName = (
  colors: [string, string][],
  role: Role,
  taken: Set<string>,
  accept: (value: string) => boolean = () => true,
): string | null => {
  const free = colors.filter(
    ([key, value]) =>
      !taken.has(key) && !STATE_WORDS.test(key.toLowerCase()) && accept(value),
  );
  for (const hint of HINTS[role]) {
    const exact = free.find(([key]) => key.toLowerCase() === hint);
    if (exact) {
      taken.add(exact[0]);
      return exact[1];
    }
  }
  for (const hint of HINTS[role]) {
    const part = free.find(([key]) =>
      key.toLowerCase().split(/[-_]/).includes(hint),
    );
    if (part) {
      taken.add(part[0]);
      return part[1];
    }
  }
  return null;
};

/** Only hex and plain rgb() are measured; every other format is shown, not compared. */
const toRgb = (color: string): [number, number, number] | null => {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color);
  if (hex) {
    const raw =
      hex[1].length <= 4 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((at) => parseInt(raw.slice(at, at + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
};

export const luminance = (color: string): number | null => {
  const rgb = toRgb(color);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string): number | null => {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const saturation = (color: string): number => {
  const rgb = toRgb(color);
  if (!rgb) return 0;
  return Math.max(...rgb) - Math.min(...rgb);
};

export const readableOn = (color: string): string => {
  const lum = luminance(color);
  return lum !== null && lum > 0.4 ? "#111111" : "#ffffff";
};

const mix = (ink: string, bg: string, share: number): string =>
  `color-mix(in srgb, ${ink} ${share}%, ${bg})`;

const guessRoles = (
  colors: [string, string][],
): Roles & { named: boolean; bodyInk: string } => {
  const taken = new Set<string>();
  const named = {
    bg: findByName(colors, "bg", taken),
    ink: findByName(colors, "ink", taken),
    primary: findByName(colors, "primary", taken),
    onPrimary: findByName(colors, "onPrimary", taken),
    surface: findByName(colors, "surface", taken),
    line: findByName(colors, "line", taken),
  };

  const measured = colors
    .map(([, value]) => value)
    .filter((v) => luminance(v) !== null);
  const byLight = [...measured].sort(
    (a, b) => (luminance(b) as number) - (luminance(a) as number),
  );
  const bg = named.bg ?? byLight[0] ?? "#ffffff";
  /**
   * A file's ink is often the text of its light surfaces, while the page it
   * names is dark: that ink would vanish, so the strongest colour reads instead.
   */
  const namedInk =
    named.ink !== null && (contrast(named.ink, bg) ?? 21) >= 3
      ? named.ink
      : null;
  const ink =
    namedInk ??
    [...measured].sort(
      (a, b) => (contrast(b, bg) ?? 0) - (contrast(a, bg) ?? 0),
    )[0] ??
    readableOn(bg);
  const legible = (value: string) =>
    (contrast(value, bg) ?? READABLE) >= READABLE;
  const muted = findByName(colors, "muted", taken, legible);
  const bodyInk = findByName(colors, "body", taken, legible) ?? ink;
  const chosen =
    named.primary ??
    [...measured].sort((a, b) => saturation(b) - saturation(a))[0] ??
    ink;
  /** A black accent on a black page would leave an invisible button. */
  const primary = (contrast(chosen, bg) ?? 21) < 1.5 ? ink : chosen;

  return {
    bg,
    ink,
    primary,
    onPrimary:
      primary === chosen
        ? (named.onPrimary ?? readableOn(primary))
        : readableOn(primary),
    surface: named.surface ?? mix(ink, bg, 4),
    muted: muted ?? mix(ink, bg, 62),
    line: named.line ?? mix(ink, bg, 14),
    strong: mix(ink, bg, 88),
    onStrong: bg,
    bodyInk,
    named: named.bg !== null && namedInk !== null && named.primary !== null,
  };
};

const VARIANT_WORDS =
  /(?:^|-)(?:hover|pressed|press|active|focus|focused|disabled)(?:-|$)/;

const findComponent = (
  tokens: DesignTokens,
  must: string[],
  avoid: string[] = [],
): ComponentTokens => {
  const found = tokens.components.find(([key]) => {
    const name = key.toLowerCase();
    const parts = name.split(/[-_]/);
    return (
      !VARIANT_WORDS.test(name) &&
      must.every((word) => parts.includes(word)) &&
      !avoid.some((word) => parts.includes(word))
    );
  });
  return found ? found[1] : {};
};

const px = (size: string): number => {
  const value = parseFloat(size);
  return /r?em$/.test(size) ? value * 16 : value;
};

const pickLevel = (
  levels: TypeLevel[],
  names: RegExp,
  min: number,
  max: number,
  target: number,
): TypeLevel | undefined => {
  const fits = (level: TypeLevel) =>
    px(level.size) >= min && px(level.size) <= max;
  const closest = (list: TypeLevel[]) =>
    [...list].sort(
      (a, b) => Math.abs(px(a.size) - target) - Math.abs(px(b.size) - target),
    )[0];
  return (
    closest(levels.filter((level) => names.test(level.name) && fits(level))) ??
    closest(levels.filter(fits))
  );
};

export const pickSample = (tokens: DesignTokens): SamplePicks => {
  const { named, bodyInk, ...roles } = guessRoles(tokens.colors);
  const levels = tokens.typography;
  return {
    roles,
    bodyInk,
    confident: tokens.fromTokens && named,
    display: pickLevel(levels, /display|headline|hero|h1/i, 28, 72, 72),
    heading: pickLevel(levels, /heading|title|subhead|h2|h3/i, 17, 30, 22),
    body: pickLevel(levels, /body|text|paragraph/i, 13, 19, 16),
    buttonPrimary:
      findComponent(tokens, ["button", "primary"]).backgroundColor !== undefined
        ? findComponent(tokens, ["button", "primary"])
        : findComponent(tokens, ["button"]),
    buttonSecondary: findComponent(tokens, ["button", "secondary"]),
    card: findComponent(tokens, ["card"], ["featured"]),
    featured: findComponent(tokens, ["featured"]),
    input: findComponent(tokens, ["input"]),
  };
};

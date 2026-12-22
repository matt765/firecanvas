import { readFileSync } from "node:fs";
import path from "node:path";

import { CARDS_PER_ROW } from "@/scripts/home/home-context";
import {
  BG_PATTERN_CHOICES,
  BUILT_IN_SETTINGS_DEFAULTS,
  MAX_DEFAULT_PER_ROW,
  type SettingsDefaults,
  THEME_CHOICES,
} from "@/utils/settings-defaults";

export interface VariantPreset {
  width: number;
  height: number | null;
  label: string | null;
}

export interface FireCanvasConfig {
  newProject: { layout: "canvas" | "single" };
  canvas: {
    referenceWidth: number;
    referenceHeight: number;
    allVariantsAlwaysLoaded: boolean;
  };
  variants: {
    web: { width: number; height: number };
    mobile: { width: number; height: number };
    presets: Record<string, VariantPreset>;
  };
  thumbnails: { generateWithChromium: boolean };
  settingsDrawerDefaultValues: SettingsDefaults;
}

const isSection = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isLength = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** Either `[width, height]` or `{ "size": [width, height], "label": "Name" }`. */
const readPreset = (entry: unknown): VariantPreset | null => {
  const described = isSection(entry);
  const size = described ? entry.size : entry;
  if (!Array.isArray(size) || !isLength(size[0])) return null;
  const label =
    described && typeof entry.label === "string" && entry.label.trim()
      ? entry.label.trim()
      : null;
  return { width: size[0], height: isLength(size[1]) ? size[1] : null, label };
};

const readPresets = (
  entries: Record<string, unknown>,
): Record<string, VariantPreset> => {
  const presets: Record<string, VariantPreset> = {};
  for (const [key, entry] of Object.entries(entries)) {
    const preset = readPreset(entry);
    if (preset) presets[key] = preset;
  }
  return presets;
};

const DEFAULTS: FireCanvasConfig = {
  newProject: { layout: "canvas" },
  canvas: {
    referenceWidth: 1440,
    referenceHeight: 900,
    allVariantsAlwaysLoaded: false,
  },
  variants: {
    web: { width: 1440, height: 2200 },
    mobile: { width: 393, height: 852 },
    /** Kept in step with the shipped file: a missing config must not quietly
     * take away the device names the documentation says a variant can use. */
    presets: readPresets({
      mobile: [393, 852],
      tablet: [834, 1210],
      "iphone-15-pro": { size: [393, 852], label: "iPhone 15 Pro" },
      "iphone-14": { size: [390, 844], label: "iPhone 14" },
      "iphone-16-plus": { size: [430, 932], label: "iPhone 16 Plus" },
      "pixel-8": { size: [412, 915], label: "Pixel 8" },
      "ipad-pro-11": { size: [834, 1210], label: 'iPad Pro 11"' },
      "ipad-pro-13": { size: [1024, 1366], label: 'iPad Pro 13"' },
      laptop: { size: [1280, 800], label: "Laptop" },
      desktop: { size: [1440, 900], label: "Desktop" },
      "desktop-wide": { size: [1920, 1080], label: "Desktop wide" },
    }),
  },
  thumbnails: { generateWithChromium: true },
  settingsDrawerDefaultValues: BUILT_IN_SETTINGS_DEFAULTS,
};

/**
 * An older file lists built-in presets as bare sizes; the menus still name
 * them. The `mobile` and `tablet` aliases have no built-in label to take.
 */
const withBuiltInLabels = (
  presets: Record<string, VariantPreset>,
): Record<string, VariantPreset> => {
  for (const [key, preset] of Object.entries(presets)) {
    if (
      preset.label === null &&
      Object.hasOwn(DEFAULTS.variants.presets, key)
    ) {
      preset.label = DEFAULTS.variants.presets[key].label;
    }
  }
  return presets;
};

/**
 * One entry per width for the width menus. Presets sharing a width collapse
 * into the first one that carries a label, so a device name wins over a bare
 * alias such as `mobile`; with no label anywhere the first key is shown.
 */
export const widthChoices = (
  presets: Record<string, VariantPreset>,
): { width: number; name: string }[] => {
  const byWidth = new Map<number, { name: string; labelled: boolean }>();
  for (const [key, preset] of Object.entries(presets)) {
    const held = byWidth.get(preset.width);
    if (held && (held.labelled || !preset.label)) continue;
    byWidth.set(preset.width, {
      name: preset.label ?? key,
      labelled: preset.label !== null,
    });
  }
  return [...byWidth.entries()]
    .map(([width, { name }]) => ({ width, name }))
    .sort((a, b) => a.width - b.width);
};

/**
 * The app's root folder: the config file lives here, and so do the projects
 * unless `FIRECANVAS_PROJECTS_FOLDER` says otherwise. It is the folder the app
 * is started from, unless `FIRECANVAS_ROOT_FOLDER` names another one.
 */
export const ROOT_FOLDER = path.resolve(
  process.env.FIRECANVAS_ROOT_FOLDER ?? process.cwd(),
);

const isLayout = (
  value: unknown,
): value is FireCanvasConfig["newProject"]["layout"] =>
  value === "canvas" || value === "single";

const isFlag = (value: unknown): value is boolean => typeof value === "boolean";

const isOneOf =
  <T>(choices: readonly T[]) =>
  (value: unknown): value is T =>
    choices.includes(value as T);

const isDefaultPerRow = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 1 &&
  (value as number) <= MAX_DEFAULT_PER_ROW;

/** Only what the file actually carries; the rest keeps its default. */
const checked = <T>(
  name: string,
  value: unknown,
  fallback: T,
  isValid: (value: unknown) => value is T,
): T => {
  if (value === undefined) return fallback;
  if (isValid(value)) return value;
  console.warn(
    `firecanvas.config.json: ${name} is not usable, keeping the default:`,
    value,
  );
  return fallback;
};

const readSection = (name: string, value: unknown): Record<string, unknown> =>
  checked<Record<string, unknown>>(name, value, {}, isSection);

const readLengths = <K extends string>(
  name: string,
  value: unknown,
  fallback: Record<K, number>,
): Record<K, number> => {
  const section = readSection(name, value);
  const lengths = { ...fallback };
  for (const key of Object.keys(fallback) as K[]) {
    lengths[key] = checked(
      `${name}.${key}`,
      section[key],
      fallback[key],
      isLength,
    );
  }
  return lengths;
};

const readSettingsDefaults = (value: unknown): SettingsDefaults => {
  const section = readSection("settingsDrawerDefaultValues", value);
  const fallback = BUILT_IN_SETTINGS_DEFAULTS;
  const read = <K extends keyof SettingsDefaults>(
    key: K,
    isValid: (value: unknown) => value is SettingsDefaults[K],
  ): SettingsDefaults[K] =>
    checked(
      `settingsDrawerDefaultValues.${key}`,
      section[key],
      fallback[key],
      isValid,
    );
  return {
    theme: read("theme", isOneOf(THEME_CHOICES)),
    backgroundPattern: read("backgroundPattern", isOneOf(BG_PATTERN_CHOICES)),
    showPatternOnHomepage: read("showPatternOnHomepage", isFlag),
    alternativeFont: read("alternativeFont", isFlag),
    homepagePagination: read("homepagePagination", isFlag),
    homepageCardsPerRow: read("homepageCardsPerRow", isOneOf(CARDS_PER_ROW)),
    variantsPerRow: read("variantsPerRow", isDefaultPerRow),
  };
};

/**
 * Read once when the server starts rather than folded in while building, so a
 * setting changed after an install takes effect on the next start - the file
 * is meant to be edited by whoever runs the app, not by whoever ships it.
 *
 * A missing or broken file leaves every default in place: a typo here must not
 * be able to stop the app from coming up.
 */
const load = (): FireCanvasConfig => {
  const configFile = path.join(ROOT_FOLDER, "firecanvas.config.json");
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configFile, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Could not read ${configFile}, using the defaults:`, error);
    }
    return DEFAULTS;
  }
  if (!raw || typeof raw !== "object") return DEFAULTS;

  const file = raw as { [K in keyof FireCanvasConfig]?: unknown };
  const canvas = readSection("canvas", file.canvas);
  const variants = readSection("variants", file.variants);
  return {
    newProject: {
      layout: checked(
        "newProject.layout",
        readSection("newProject", file.newProject).layout,
        DEFAULTS.newProject.layout,
        isLayout,
      ),
    },
    canvas: {
      ...readLengths("canvas", canvas, {
        referenceWidth: DEFAULTS.canvas.referenceWidth,
        referenceHeight: DEFAULTS.canvas.referenceHeight,
      }),
      allVariantsAlwaysLoaded: checked(
        "canvas.allVariantsAlwaysLoaded",
        canvas.allVariantsAlwaysLoaded,
        DEFAULTS.canvas.allVariantsAlwaysLoaded,
        isFlag,
      ),
    },
    variants: {
      web: readLengths("variants.web", variants.web, DEFAULTS.variants.web),
      mobile: readLengths(
        "variants.mobile",
        variants.mobile,
        DEFAULTS.variants.mobile,
      ),
      presets: isSection(variants.presets)
        ? withBuiltInLabels(readPresets(variants.presets))
        : DEFAULTS.variants.presets,
    },
    thumbnails: {
      generateWithChromium: checked(
        "thumbnails.generateWithChromium",
        readSection("thumbnails", file.thumbnails).generateWithChromium,
        DEFAULTS.thumbnails.generateWithChromium,
        isFlag,
      ),
    },
    settingsDrawerDefaultValues: readSettingsDefaults(
      file.settingsDrawerDefaultValues,
    ),
  };
};

export const config = load();

export type ThemeChoice = "dark" | "light" | "system";
export type BgPatternChoice = "default" | "grid" | "none";

export interface SettingsDefaults {
  theme: ThemeChoice;
  backgroundPattern: BgPatternChoice;
  showPatternOnHomepage: boolean;
  alternativeFont: boolean;
  homepagePagination: boolean;
  homepageCardsPerRow: number;
  variantsPerRow: number;
}

export const THEME_CHOICES: readonly ThemeChoice[] = [
  "dark",
  "light",
  "system",
];
export const BG_PATTERN_CHOICES: readonly BgPatternChoice[] = [
  "default",
  "grid",
  "none",
];
/** The choices of the variants-per-row select in the settings drawer. */
export const MAX_DEFAULT_PER_ROW = 12;

/** What the settings drawer starts from when `firecanvas.config.json` says nothing. */
export const BUILT_IN_SETTINGS_DEFAULTS: SettingsDefaults = {
  theme: "dark",
  backgroundPattern: "default",
  showPatternOnHomepage: false,
  alternativeFont: false,
  homepagePagination: false,
  homepageCardsPerRow: 4,
  variantsPerRow: 8,
};

/**
 * The defaults from `firecanvas.config.json`, which the shell's head script
 * hands to the page before anything else runs. A choice stored in the browser
 * always wins over them.
 */
export const settingsDefaults = (): SettingsDefaults =>
  (typeof window !== "undefined" && window.fcSettingsDefaults) ||
  BUILT_IN_SETTINGS_DEFAULTS;

/** A switch stores `on` or `off`; with neither, the default decides. */
export const storedSwitch = (stored: string | null, fallback: boolean) =>
  stored === "on" ? true : stored === "off" ? false : fallback;

/** The font switch stores `alternative` or `default`. */
export const storedAlternativeFont = (stored: string | null) =>
  stored === "alternative"
    ? true
    : stored === "default"
      ? false
      : settingsDefaults().alternativeFont;

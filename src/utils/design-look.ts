import { pickSample } from "@/utils/design-roles";
import { readDesignTokens } from "@/utils/design-tokens";

export type LookFamily = "serif" | "sans" | "mono";

/**
 * What a card in the picker draws of a style: the same roles the sample page
 * picks, cut down to a page, a word, a card and a button. Every value has
 * passed the checks in design-tokens.ts.
 */
export interface DesignLook {
  bg: string;
  ink: string;
  line: string;
  surface: string;
  /** The text on that surface, which a file can set apart from the page. */
  cardInk: string;
  button: string;
  onButton: string;
  buttonRadius: string;
  cardRadius: string;
  weight: string;
  tracking: string;
  family: LookFamily;
}

/** The generic family the stack falls back to: the one thing the app can show without loading a face. */
const familyOf = (families: string[]): LookFamily => {
  const stack = families.join(",").toLowerCase();
  if (/mono/.test(stack)) return "mono";
  if (/(^|,|\s)serif\b/.test(stack.replace(/sans-serif/g, ""))) return "serif";
  return "sans";
};

export const readLook = (text: string, label: string): DesignLook | null => {
  const tokens = readDesignTokens(text, label);
  if (tokens.colors.length === 0) return null;
  const picks = pickSample(tokens);
  const { roles } = picks;
  const button = picks.buttonPrimary;
  const level = picks.display ?? picks.heading ?? picks.body;
  return {
    bg: roles.bg,
    ink: roles.ink,
    line: roles.line,
    surface: picks.card.backgroundColor ?? roles.surface,
    cardInk: picks.card.textColor ?? roles.ink,
    button: button.backgroundColor ?? roles.primary,
    onButton: button.textColor ?? roles.onPrimary,
    buttonRadius: button.rounded ?? "8px",
    cardRadius: picks.card.rounded ?? "8px",
    weight: level?.weight || "600",
    tracking: level?.letterSpacing || "0",
    family: familyOf(level?.families ?? []),
  };
};

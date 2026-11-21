import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { DESIGN_SYSTEMS_DIR } from "@/utils/design-systems";
import type { TypeLevel } from "@/utils/design-tokens";

/**
 * The table lives beside the catalog as Markdown because the agent reads it
 * too: the preview and the variants then reach for the same family.
 */
const TABLE_FILE = path.join(DESIGN_SYSTEMS_DIR, "FONT-SUBSTITUTES.md");

const GOOGLE_FAMILY = /^[A-Za-z0-9 ]{1,60}$/;

/** Families every system has, or keywords for one: nothing to load, nothing to replace. */
const SYSTEM = new Set([
  "arial",
  "arial black",
  "georgia",
  "times new roman",
  "helvetica",
  "helvetica neue",
  "monospace",
  "ui-monospace",
  "ui-sans-serif",
  "ui-serif",
  "system-ui",
  "-apple-system",
  "sans-serif",
  "serif",
]);

let table: Map<string, string> | null = null;

const readTable = (): Map<string, string> => {
  if (table) return table;
  table = new Map();
  if (!existsSync(TABLE_FILE)) return table;
  try {
    const rows = readFileSync(TABLE_FILE, "utf8").split(/\r?\n/);
    for (const row of rows) {
      const cells = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/.exec(row);
      if (!cells || /^-+$/.test(cells[1]) || /^font in/i.test(cells[1]))
        continue;
      if (GOOGLE_FAMILY.test(cells[2])) {
        table.set(cells[1].toLowerCase(), cells[2]);
      }
    }
  } catch (error) {
    console.error(`Could not read ${TABLE_FILE}:`, error);
  }
  return table;
};

export type FontKind = "google" | "substitute" | "system" | "missing";

export interface FontNote {
  declared: string;
  shown: string;
  kind: FontKind;
}

export interface FontPlan {
  stack: (level?: TypeLevel) => string;
  imports: string[];
  notes: FontNote[];
}

const quote = (family: string): string =>
  SYSTEM.has(family.toLowerCase()) && !family.includes(" ")
    ? family
    : `'${family}'`;

const weightOf = (level: TypeLevel): string =>
  level.weight === "bold"
    ? "700"
    : level.weight === "normal" || !level.weight
      ? "400"
      : level.weight;

/** `block`, not `swap`: the preview is shown once ready, and no face may change after. */
const googleUrl = (family: string, weight?: string): string =>
  `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}${
    weight ? `:wght@${weight}` : ""
  }&display=block`;

/**
 * One request per family and weight: a single request asking for a weight the
 * family lacks fails whole, and the plain request keeps the regular cut when
 * every weighted one does.
 */
export const planFonts = (levels: TypeLevel[]): FontPlan => {
  const substitutes = readTable();
  const notes = new Map<string, FontNote>();
  const weights = new Map<string, Set<string>>();

  const shownFor = (declared: string): FontNote => {
    const known = notes.get(declared.toLowerCase());
    if (known) return known;
    const lower = declared.toLowerCase();
    const substitute = substitutes.get(lower);
    const note: FontNote = SYSTEM.has(lower)
      ? { declared, shown: declared, kind: "system" }
      : substitute
        ? {
            declared,
            shown: substitute,
            kind: substitute.toLowerCase() === lower ? "google" : "substitute",
          }
        : { declared, shown: "", kind: "missing" };
    notes.set(lower, note);
    return note;
  };

  for (const level of levels) {
    const first = level.families[0];
    if (!first) continue;
    const note = shownFor(first);
    if (note.kind !== "google" && note.kind !== "substitute") continue;
    const set = weights.get(note.shown) ?? new Set<string>();
    set.add(weightOf(level));
    weights.set(note.shown, set);
  }

  const imports: string[] = [];
  for (const [family, used] of weights) {
    imports.push(googleUrl(family));
    for (const weight of used) imports.push(googleUrl(family, weight));
  }

  const stack = (level?: TypeLevel): string => {
    const families = level?.families ?? [];
    if (families.length === 0) return "system-ui, sans-serif";
    const note = shownFor(families[0]);
    const list = [families[0]];
    if (note.shown && note.shown !== families[0]) list.push(note.shown);
    list.push(...families.slice(1));
    return [...new Set(list)].map(quote).join(", ") + ", system-ui, sans-serif";
  };

  return { stack, imports, notes: [...notes.values()] };
};

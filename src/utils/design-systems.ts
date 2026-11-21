import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { CATALOG_BLURBS } from "@/utils/design-blurbs";
import { type DesignLook, readLook } from "@/utils/design-look";
import {
  readBlurb,
  readDescription,
  readName,
  readPalette,
} from "@/utils/design-md";
import { MAX_DESIGN_BYTES } from "@/utils/design-tokens";
import { PROJECTS_DIR } from "@/utils/projects";

/**
 * The catalog sits beside the projects folder, next to AGENTS.md and
 * design-skills/, so the path the app writes is the path the agent is told to
 * read.
 */
export const DESIGN_SYSTEMS_DIR = path.join(
  path.dirname(PROJECTS_DIR),
  "design-systems",
);

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface DesignSystemEntry {
  id: string;
  name: string;
  description: string;
  /** Brand colours in the order the document introduces them. */
  palette: string[];
  /** The look in a line, for the card. */
  blurb: string;
  /** Null for a file with no colours to draw. */
  look: DesignLook | null;
}

export const isValidDesignSystemId = (id: string): boolean =>
  ID_PATTERN.test(id);

/**
 * The text of a DESIGN.md, or null when there is none or it is over the size
 * limit. A file that large is not a design system, and reading it would hold
 * the server up.
 */
export const readDesignFile = async (file: string): Promise<string | null> => {
  const info = await stat(file).catch(() => null);
  if (!info || !info.isFile() || info.size > MAX_DESIGN_BYTES) return null;
  return readFile(file, "utf8");
};

export const catalogDesignFile = (id: string): string | null =>
  isValidDesignSystemId(id)
    ? path.join(DESIGN_SYSTEMS_DIR, id, "DESIGN.md")
    : null;

/** What a card in the picker shows, read out of one DESIGN.md. */
export const describeDesign = (
  text: string,
  id: string,
): Omit<DesignSystemEntry, "id"> => ({
  name: readName(text, id),
  description: readDescription(text),
  palette: readPalette(text),
  blurb: Object.hasOwn(CATALOG_BLURBS, id)
    ? CATALOG_BLURBS[id]
    : readBlurb(text),
  look: readLook(text, id),
});

let cached: DesignSystemEntry[] | null = null;

const readEntry = async (id: string): Promise<DesignSystemEntry | null> => {
  const design = catalogDesignFile(id);
  if (!design || !existsSync(design)) return null;

  try {
    const text = await readDesignFile(design);
    if (text === null) return null;
    return { id, ...describeDesign(text, id) };
  } catch (error) {
    console.error(`Could not read the design system "${id}"`, error);
    return null;
  }
};

/**
 * Read once per run. The catalog ships with the app, and a user who drops a
 * folder into it restarts the server anyway.
 */
export const listDesignSystems = async (): Promise<DesignSystemEntry[]> => {
  if (cached) return cached;
  if (!existsSync(DESIGN_SYSTEMS_DIR)) return [];

  try {
    const entries = await readdir(DESIGN_SYSTEMS_DIR, { withFileTypes: true });
    const ids = entries
      .filter((entry) => entry.isDirectory() && ID_PATTERN.test(entry.name))
      .map((entry) => entry.name);

    const read = await Promise.all(ids.map(readEntry));
    cached = read
      .filter((entry): entry is DesignSystemEntry => entry !== null)
      .sort((a, b) => a.name.localeCompare(b.name));
    return cached;
  } catch (error) {
    console.error("Could not read the design system catalog", error);
    return [];
  }
};

export const designSystemExists = async (id: string): Promise<boolean> => {
  if (!isValidDesignSystemId(id)) return false;
  const all = await listDesignSystems();
  return all.some((entry) => entry.id === id);
};

/**
 * The catalog file a project's DESIGN.md is a byte-for-byte copy of, if any.
 * Only such a copy may be replaced or removed by the app: anything else is the
 * user's own work.
 */
export const matchCatalogCopy = async (
  bytes: Buffer,
): Promise<string | null> => {
  const all = await listDesignSystems();
  for (const entry of all) {
    const file = catalogDesignFile(entry.id);
    if (!file) continue;
    const info = await stat(file).catch(() => null);
    if (!info || info.size !== bytes.length) continue;
    try {
      if ((await readFile(file)).equals(bytes)) return entry.id;
    } catch (error) {
      console.error(`Could not read ${file}:`, error);
    }
  }
  return null;
};

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  ConflictError,
  isMissing,
  isValidVariantFile,
  reportOnce,
  variantDir,
} from "@/utils/project-meta";
import { writeJson } from "@/utils/project-writes";

export const WIDTHS_FILE = "_widths.json";

/** The lowest and highest a canvas width may be set to, matching the dialog. */
export const MIN_WIDTH = 200;
export const MAX_WIDTH = 4000;

/**
 * Widths chosen on the canvas, per variant file.
 *
 * They live here rather than in the variant itself: a width picked to look at a
 * design is not the width the design was written for, and the app never edits a
 * variant's own markup. Keeping them on disk rather than in one browser is what
 * lets the project list show a card the same way this canvas does.
 */
export const readVariantWidths = async (
  slug: string,
  page = "",
): Promise<Record<string, number>> => {
  const dir = variantDir(slug, page);
  if (!dir) return {};
  try {
    return await loadWidths(dir);
  } catch (error) {
    reportOnce("read", path.join(dir, WIDTHS_FILE), error);
    return {};
  }
};

const damagedWidths = (cause?: unknown): ConflictError =>
  new ConflictError(
    `${WIDTHS_FILE} cannot be read, so it was not changed. Fix the file and try again.`,
    { cause },
  );

/**
 * What a write starts from. A file that is there but unreadable throws instead
 * of reading as empty, so the write cannot replace the widths it holds.
 */
export const loadWidths = async (
  dir: string,
): Promise<Record<string, number>> => {
  let parsed: unknown;
  try {
    const raw = await readFile(path.join(dir, WIDTHS_FILE), "utf8");
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (error) {
    if (isMissing(error)) return {};
    throw error instanceof SyntaxError ? damagedWidths(error) : error;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw damagedWidths();
  }
  const widths: Record<string, number> = {};
  for (const [file, value] of Object.entries(parsed)) {
    if (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= MIN_WIDTH &&
      value <= MAX_WIDTH
    ) {
      widths[file] = Math.round(value);
    }
  }
  return widths;
};

/**
 * Records or clears one variant's width. A width of zero means "back to what
 * the file declares", which is how the canvas offers it.
 */
export const setVariantWidth = async (
  slug: string,
  file: string,
  width: number,
  page = "",
): Promise<Record<string, number> | null> => {
  const dir = variantDir(slug, page);
  if (!dir || !existsSync(dir)) return null;
  if (!isValidVariantFile(file)) return null;

  const widths = await loadWidths(dir);
  if (width >= MIN_WIDTH && width <= MAX_WIDTH) {
    widths[file] = Math.round(width);
  } else {
    delete widths[file];
  }

  await writeJson(dir, WIDTHS_FILE, widths);
  return widths;
};

/**
 * A width belongs to the file it was picked for, so it follows the file when
 * it is renamed, copied or deleted. Best effort: the file itself has already
 * changed by then.
 */
const changeWidths = async (
  slug: string,
  page: string,
  change: (widths: Record<string, number>) => boolean,
): Promise<void> => {
  const dir = variantDir(slug, page);
  if (!dir) return;
  try {
    const widths = await loadWidths(dir);
    if (!change(widths)) return;
    await writeJson(dir, WIDTHS_FILE, widths);
  } catch (error) {
    console.error(`Could not update ${WIDTHS_FILE}:`, error);
  }
};

/**
 * Written before the new file appears: the folder watcher may push the new
 * file to the canvas at once, and it takes the width it finds at that moment.
 */
export const shareWidth = (
  slug: string,
  page: string,
  from: string,
  to: string,
) =>
  changeWidths(slug, page, (widths) => {
    if (!(from in widths) && !(to in widths)) return false;
    if (from in widths) widths[to] = widths[from];
    else delete widths[to];
    return true;
  });

/** `shareWidth` for a file going to another page, whose widths are in another folder. */
export const carryWidth = async (
  slug: string,
  from: string,
  to: string,
  file: string,
) => {
  const width = (await readVariantWidths(slug, from))[file];
  await changeWidths(slug, to, (widths) => {
    if (width === undefined && !(file in widths)) return false;
    if (width === undefined) delete widths[file];
    else widths[file] = width;
    return true;
  });
};

export const dropWidth = (slug: string, page: string, file: string) =>
  changeWidths(slug, page, (widths) => {
    if (!(file in widths)) return false;
    delete widths[file];
    return true;
  });

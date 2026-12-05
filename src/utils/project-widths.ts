import { existsSync, statSync } from "node:fs";
import path from "node:path";

import {
  editSection,
  markArranged,
  type ProjectFile,
  readSection,
  updateProjectFile,
  type VariantData,
  viewProjectFile,
} from "@/utils/project-file";
import {
  isMissing,
  isValidVariantFile,
  projectDir,
  variantDir,
} from "@/utils/project-meta";

/** The lowest and highest a canvas width may be set to, matching the dialog. */
export const MIN_WIDTH = 200;
export const MAX_WIDTH = 4000;

/** A measured height above this is a page feeding its own frame, not a page. */
export const MAX_HEIGHT = 100000;

const isWidth = (value: number): boolean =>
  Number.isFinite(value) && value >= MIN_WIDTH && value <= MAX_WIDTH;

/** The widths the file holds that are in range, rounded the way they are shown. */
export const cleanWidths = (
  widths: Record<string, number>,
): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [file, value] of Object.entries(widths)) {
    if (isWidth(value)) out[file] = Math.round(value);
  }
  return out;
};

/**
 * Widths chosen on the canvas, per variant file.
 *
 * They live with the project rather than in the variant itself: a width
 * picked to look at a design is not the width the design was written for,
 * and the app never edits a variant's own markup. Keeping them on disk rather
 * than in one browser is what lets the project list show a card the same way
 * this canvas does.
 */
export const readVariantWidths = async (
  slug: string,
  page = "",
): Promise<Record<string, number>> => {
  const root = projectDir(slug);
  if (!root) return {};
  return cleanWidths(readSection(await viewProjectFile(root), page).widths);
};

/** Every page's data at once, for a reader that needs more than the widths. */
export const readPageData = async (
  slug: string,
  page = "",
): Promise<VariantData> => {
  const root = projectDir(slug);
  return readSection(root ? await viewProjectFile(root) : null, page);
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
  const root = projectDir(slug);
  const dir = variantDir(slug, page);
  if (!root || !dir || !existsSync(dir)) return null;
  if (!isValidVariantFile(file)) return null;

  return updateProjectFile(root, (data) => {
    const section = editSection(data, page);
    if (!section) return null;
    const before = section.widths[file];
    if (isWidth(width)) section.widths[file] = Math.round(width);
    else delete section.widths[file];
    if (section.widths[file] !== before) markArranged(data);
    return cleanWidths(section.widths);
  });
};

/**
 * What the project keeps about one file - the width picked for it and the
 * height it was measured at - follows the file when it is renamed, copied,
 * moved or deleted. Best effort: the file itself has already changed by then.
 */
const changeSizes = async (
  slug: string,
  change: (data: ProjectFile) => boolean,
): Promise<void> => {
  const root = projectDir(slug);
  if (!root) return;
  try {
    await updateProjectFile(root, (data) => {
      if (change(data)) markArranged(data);
    });
  } catch (error) {
    console.error(`Could not update the sizes kept for "${slug}":`, error);
  }
};

const copySizes = (
  from: VariantData,
  to: VariantData,
  a: string,
  b: string,
) => {
  if (a in from.widths) to.widths[b] = from.widths[a];
  else delete to.widths[b];
  /** Undated: a copied file is newer than the reading, yet shows the same page. */
  if (a in from.heights) {
    to.heights[b] = {
      width: from.heights[a].width,
      height: from.heights[a].height,
    };
  } else delete to.heights[b];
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
  changeSizes(slug, (data) => {
    const section = editSection(data, page);
    if (!section) return false;
    const had = section.widths[to];
    copySizes(section, section, from, to);
    return section.widths[to] !== had;
  });

/** `shareWidth` for a file going to another page. */
export const carryWidth = (
  slug: string,
  from: string,
  to: string,
  file: string,
) =>
  changeSizes(slug, (data) => {
    const source = editSection(data, from);
    const target = editSection(data, to);
    if (!source || !target) return false;
    const had = target.widths[file];
    copySizes(source, target, file, file);
    return target.widths[file] !== had;
  });

export const dropWidth = (slug: string, page: string, file: string) =>
  changeSizes(slug, (data) => {
    const section = editSection(data, page);
    if (!section) return false;
    const had = file in section.widths;
    delete section.widths[file];
    delete section.heights[file];
    return had;
  });

/** The file's modification time, or null for a file that is not there. */
const fileTime = (full: string): number | null => {
  try {
    return Math.trunc(statSync(full).mtimeMs);
  } catch (error) {
    if (!isMissing(error)) console.error(`Could not read ${full}:`, error);
    return null;
  }
};

/**
 * Heights the canvas measured, each with the width it was measured at: a page
 * at another width is another height. The file's modification time goes with
 * it, so a reading taken before the file changed is not offered again. Only a
 * change is written, and a height changes nothing the project list shows, so
 * `arrangedAt` stays as it was.
 */
export const recordHeights = async (
  slug: string,
  page: string,
  heights: Record<string, { width: number; height: number }>,
): Promise<boolean> => {
  const root = projectDir(slug);
  const dir = variantDir(slug, page);
  if (!root || !dir || !existsSync(dir)) return false;
  return updateProjectFile(root, (data) => {
    const section = editSection(data, page);
    if (!section) return false;
    for (const [file, size] of Object.entries(heights)) {
      if (!isValidVariantFile(file)) continue;
      const mtime = fileTime(path.join(dir, file));
      if (mtime === null) continue;
      const width = Math.round(size.width);
      const height = Math.round(size.height);
      if (!(width > 0) || !(height > 0) || height > MAX_HEIGHT) continue;
      section.heights[file] = { width, height, mtime };
    }
    return true;
  });
};

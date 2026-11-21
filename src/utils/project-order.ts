import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  isMissing,
  isValidVariantFile,
  pageStaysInProject,
  reportedFiles,
  reportOnce,
  variantDir,
} from "@/utils/project-meta";
import { writeJson } from "@/utils/project-writes";

export const ORDER_FILE = "_order.json";

const byName = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/**
 * Oldest first, by when each file was created. A file system that keeps no
 * creation time reports 0, so the modification time stands in for it.
 */
const byCreation = async (dir: string, files: string[]): Promise<string[]> => {
  const born = new Map<string, number>();
  await Promise.all(
    files.map(async (file) => {
      try {
        const info = await stat(path.join(dir, file));
        born.set(file, info.birthtimeMs || info.mtimeMs);
      } catch (error) {
        console.error(`Could not read the creation time of ${file}:`, error);
        born.set(file, Infinity);
      }
    }),
  );
  return [...files].sort(
    (a, b) => (born.get(a) ?? 0) - (born.get(b) ?? 0) || byName(a, b),
  );
};

/**
 * Null when the file is there but cannot be read: the order it holds was
 * arranged by hand or by an agent, so nothing may write over it until it is
 * fixed.
 */
const readOrder = async (dir: string): Promise<string[] | null> => {
  const file = path.join(dir, ORDER_FILE);
  try {
    const raw = await readFile(file, "utf8");
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!Array.isArray(parsed)) {
      reportOnce(
        "read",
        file,
        new Error(`${ORDER_FILE} does not hold an array`),
      );
      return null;
    }
    reportedFiles.delete(`read ${file}`);
    return parsed.filter((entry): entry is string => typeof entry === "string");
  } catch (error) {
    if (isMissing(error)) return [];
    reportOnce("read", file, error);
    return null;
  }
};

/**
 * What the server last wrote to each `_order.json`, keyed by its full path. The
 * writes are queued in call order, so the last one recorded is the one the
 * file ends up holding; the watcher compares against it to tell the server's
 * own writes from a change made by hand or by an agent.
 */
const ownOrders = new Map<string, string>();

export const isOwnOrderWrite = (file: string, content: string): boolean =>
  ownOrders.get(file) === content;

/**
 * When each `_order.json` was last written only to append files new to it.
 * Those files carry dates of their own, so such a write is bookkeeping, not
 * work on the project, and `lastUpdated` leaves it out.
 */
export const appendStamps = new Map<string, number>();

const writeOrder = (dir: string, files: string[]) => {
  appendStamps.delete(path.join(dir, ORDER_FILE));
  ownOrders.set(
    path.join(dir, ORDER_FILE),
    JSON.stringify(files, null, 2) + "\n",
  );
  return writeJson(dir, ORDER_FILE, files);
};

const rememberAppend = async (dir: string, files: string[]) => {
  const file = path.join(dir, ORDER_FILE);
  if (ownOrders.get(file) !== JSON.stringify(files, null, 2) + "\n") return;
  try {
    appendStamps.set(file, (await stat(file)).mtimeMs);
  } catch (error) {
    console.error(`Could not read the date of ${file}:`, error);
  }
};

/**
 * The index is what orders variants; the folder only says which of them still
 * exist. Names the index does not know are appended oldest first, so a batch
 * an agent has just written lands at the end, in the order it was made,
 * instead of interleaving with the order the user arranged by hand.
 */
const reconcile = async (
  dir: string,
  present: string[],
  writable: boolean,
): Promise<string[]> => {
  const read = await readOrder(dir);
  const saved = read ?? [];
  const exists = new Set(present);
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const file of saved) {
    if (!exists.has(file) || seen.has(file)) continue;
    seen.add(file);
    ordered.push(file);
  }
  ordered.push(
    ...(await byCreation(
      dir,
      present.filter((file) => !seen.has(file)),
    )),
  );

  /** A read-only folder still lists; it just cannot remember an arrangement. */
  if (
    writable &&
    read !== null &&
    (ordered.length !== saved.length || ordered.some((f, i) => f !== saved[i]))
  ) {
    try {
      await writeOrder(dir, ordered);
    } catch (error) {
      reportOnce("write", path.join(dir, ORDER_FILE), error);
      return ordered;
    }
    if (saved.every((file, at) => ordered[at] === file)) {
      await rememberAppend(dir, ordered);
    }
  }
  return ordered;
};

export const listVariants = async (
  slug: string,
  page = "",
): Promise<string[]> => {
  const dir = variantDir(slug, page);
  if (!dir || !existsSync(dir)) return [];
  try {
    const entries = await readdir(dir);
    return await reconcile(
      dir,
      entries.filter(isValidVariantFile),
      !page || pageStaysInProject(slug, dir),
    );
  } catch (error) {
    reportOnce("read", dir, error);
    return [];
  }
};

/**
 * Reorders the index to the order given. Names that do not exist are dropped
 * and ones left out keep their relative position at the end, so a stale list
 * from a tab that missed a change cannot delete a variant from the canvas.
 */
export const setVariantOrder = async (
  slug: string,
  files: string[],
  page = "",
): Promise<string[] | null> => {
  const dir = variantDir(slug, page);
  if (!dir || !existsSync(dir)) return null;
  if (page && !pageStaysInProject(slug, dir)) return null;

  const present = await listVariants(slug, page);
  const exists = new Set(present);
  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const file of files) {
    if (typeof file !== "string" || !exists.has(file) || seen.has(file))
      continue;
    seen.add(file);
    ordered.push(file);
  }
  for (const file of present) {
    if (!seen.has(file)) ordered.push(file);
  }

  await writeOrder(dir, ordered);
  return ordered;
};

/** Keeps a renamed variant where it was instead of sending it to the end. */
export const replaceInOrder = async (
  dir: string,
  from: string,
  to: string,
): Promise<void> => {
  const saved = await readOrder(dir);
  if (!saved) return;
  const at = saved.indexOf(from);
  if (at === -1 || saved.includes(to)) return;
  saved[at] = to;
  await writeOrder(dir, saved);
};

export const removeFromOrder = async (
  dir: string,
  file: string,
): Promise<void> => {
  const saved = await readOrder(dir);
  if (!saved) return;
  const next = saved.filter((entry) => entry !== file);
  if (next.length === saved.length) return;
  await writeOrder(dir, next);
};

/**
 * A variant moved in keeps its old creation date, so the listing alone could
 * put it anywhere. That listing also brings the index up to date first, or the
 * page's own files would land after the newcomer.
 */
export const appendToOrder = async (
  slug: string,
  page: string,
  file: string,
): Promise<void> => {
  const dir = variantDir(slug, page);
  if (!dir) return;
  await listVariants(slug, page);
  const saved = await readOrder(dir);
  if (!saved) return;
  await writeOrder(dir, [...saved.filter((entry) => entry !== file), file]);
};

/** A copy is made to be compared with its original, so it lands next to it. */
export const insertAfterInOrder = async (
  dir: string,
  anchor: string,
  file: string,
): Promise<void> => {
  /** A listing between the copy and this write has already appended it at the end. */
  const read = await readOrder(dir);
  if (!read) return;
  const saved = read.filter((entry) => entry !== file);
  const at = saved.indexOf(anchor);
  if (at === -1) return;
  saved.splice(at + 1, 0, file);
  await writeOrder(dir, saved);
};

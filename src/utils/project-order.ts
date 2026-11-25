import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  editSection,
  locateFolder,
  markArranged,
  readProjectFile,
  readSection,
  updateProjectFile,
} from "@/utils/project-file";
import {
  isValidVariantFile,
  pageStaysInProject,
  reportOnce,
  variantDir,
} from "@/utils/project-meta";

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
 * Null when the project file is there but cannot be read: the order it holds
 * was arranged by hand or by an agent, so nothing may write over it until it
 * is fixed. The order it last held whole still lists the variants.
 */
const readOrder = async (
  dir: string,
): Promise<{ order: string[]; writable: boolean }> => {
  const place = locateFolder(dir);
  if (!place) return { order: [], writable: false };
  const read = await readProjectFile(place.root);
  if (read.state === "missing") return { order: [], writable: true };
  return {
    order: readSection(read.data, place.page).order,
    writable: read.state === "ok",
  };
};

/**
 * Only an arrangement counts as work on the project: appending files new to
 * the order is bookkeeping, as those files carry dates of their own, so it
 * leaves `arrangedAt` as it was.
 */
const writeOrder = async (
  dir: string,
  files: string[],
  append = false,
): Promise<void> => {
  const place = locateFolder(dir);
  if (!place) return;
  await updateProjectFile(place.root, (data) => {
    const section = editSection(data, place.page);
    if (!section) return;
    if (JSON.stringify(section.order) === JSON.stringify(files)) return;
    section.order = files;
    if (!append) markArranged(data);
  });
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
  const saved = read.order;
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
    read.writable &&
    (ordered.length !== saved.length || ordered.some((f, i) => f !== saved[i]))
  ) {
    try {
      await writeOrder(
        dir,
        ordered,
        saved.every((file, at) => ordered[at] === file),
      );
    } catch (error) {
      reportOnce("write", dir, error);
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

/** Reads and edits the order in one step, so no other change lands in between. */
const changeOrder = async (
  dir: string,
  change: (order: string[]) => string[] | null,
): Promise<void> => {
  const place = locateFolder(dir);
  if (!place) return;
  await updateProjectFile(place.root, (data) => {
    const section = editSection(data, place.page);
    if (!section) return;
    const next = change([...section.order]);
    if (!next || JSON.stringify(next) === JSON.stringify(section.order)) return;
    section.order = next;
    markArranged(data);
  });
};

/** Keeps a renamed variant where it was instead of sending it to the end. */
export const replaceInOrder = (
  dir: string,
  from: string,
  to: string,
): Promise<void> =>
  changeOrder(dir, (saved) => {
    const at = saved.indexOf(from);
    if (at === -1 || saved.includes(to)) return null;
    saved[at] = to;
    return saved;
  });

export const removeFromOrder = (dir: string, file: string): Promise<void> =>
  changeOrder(dir, (saved) => saved.filter((entry) => entry !== file));

/**
 * A variant moved in keeps its old creation date, so the listing alone could
 * put it anywhere. That listing also brings the order up to date first, or the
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
  await changeOrder(dir, (saved) => [
    ...saved.filter((entry) => entry !== file),
    file,
  ]);
};

/** A copy is made to be compared with its original, so it lands next to it. */
export const insertAfterInOrder = (
  dir: string,
  anchor: string,
  file: string,
): Promise<void> =>
  changeOrder(dir, (read) => {
    /** A listing between the copy and this write has already appended it at the end. */
    const saved = read.filter((entry) => entry !== file);
    const at = saved.indexOf(anchor);
    if (at === -1) return null;
    saved.splice(at + 1, 0, file);
    return saved;
  });

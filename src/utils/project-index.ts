import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";

import {
  inferProjectMeta,
  isMissing,
  isValidSlug,
  type ProjectMeta,
  projectRelativePath,
  PROJECTS_DIR,
  readPages,
  readProjectMeta,
  registeredPages,
  reportOnce,
} from "@/utils/project-meta";
import { listVariants } from "@/utils/project-order";
import {
  coverOf,
  coverStamp,
  defaultViewport,
  lastUpdated,
  listVisiblePages,
  timeOf,
} from "@/utils/project-variants";

export interface IndexEntry extends ProjectMeta {
  /** Summed over every page. */
  variantCount: number;
  /** Every page, the root one included. */
  pageCount: number;
  /** What deleting the project takes off the disk, hidden pages included. */
  storedVariantCount: number;
  /** Relative to the project folder, so it names the page folder too. */
  firstVariant: string | null;
  firstVariantWidth: number;
  firstVariantHeight: number | null;
  firstVariantMtime: number;
  /** When the card's picture last went out of date. */
  coverStamp: number;
}

/** Folders already named in the console, so each is reported once per run. */
const skippedFolders = new Set<string>();

/**
 * A folder whose name is not a valid slug is left out of the list; saying so
 * once keeps a project saved under the wrong name from vanishing without a
 * trace. `_` and `.` folders are the app's own or hidden ones and stay quiet.
 */
const warnSkippedFolder = (name: string): void => {
  if (
    name.startsWith("_") ||
    name.startsWith(".") ||
    skippedFolders.has(name)
  ) {
    return;
  }
  skippedFolders.add(name);
  console.warn(
    `Skipped the folder "${name}" in ${PROJECTS_DIR}: a project folder name may only contain lowercase letters a-z, digits 0-9 and hyphens, must start with a letter or digit and be at most 64 characters long.`,
  );
};

export const getProjectsWithCounts = async (): Promise<IndexEntry[]> => {
  if (!existsSync(PROJECTS_DIR)) return [];

  const entries = await readdir(PROJECTS_DIR, { withFileTypes: true }).catch(
    (error: unknown) => {
      if (!isMissing(error)) reportOnce("read", PROJECTS_DIR, error);
      return [];
    },
  );

  const result: IndexEntry[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!isValidSlug(entry.name)) {
      warnSkippedFolder(entry.name);
      continue;
    }
    const meta = await readProjectMeta(entry.name);
    const lists = await listVisiblePages(entry.name, meta);
    const variantCount = lists.reduce(
      (sum, [, files]) => sum + files.length,
      0,
    );
    if (!meta && variantCount === 0) continue;
    const resolved = meta ?? (await inferProjectMeta(entry.name));
    if (!resolved) continue;

    /** Hidden pages still count as work done and as files a delete removes. */
    const stored: [string, string[]][] = [];
    for (const page of registeredPages(readPages(meta))) {
      stored.push([page, await listVariants(entry.name, page)]);
    }

    /** The height comes along for the ride: a card showing a phone-sized
     * variant has to know how tall one screen of it is. */
    const cover = await coverOf(entry.name, resolved.kind, lists);
    const info = cover?.info ?? null;

    /**
     * A width chosen on the canvas wins here, so a card shows the project the
     * way its canvas does. The declared height goes with the declared width, so
     * an override drops it and lets one screen's worth be assumed instead.
     */
    const chosen = info?.widthOverride ?? null;
    const width = chosen ?? info?.width ?? defaultViewport(resolved.kind).width;
    const height = chosen ? null : (info?.height ?? null);
    /** Stamps the preview URL so a changed file gets a fresh one. */
    const mtime = info ? Math.trunc(info.mtime) : 0;

    result.push({
      ...resolved,
      updatedAt: await lastUpdated(entry.name, resolved.updatedAt, stored),
      variantCount,
      pageCount: lists.length,
      storedVariantCount: stored.reduce(
        (sum, [, files]) => sum + files.length,
        0,
      ),
      firstVariant: cover
        ? projectRelativePath(cover.page, cover.info.file)
        : null,
      firstVariantWidth: width,
      firstVariantHeight: height,
      coverStamp: await coverStamp(entry.name, mtime, cover?.page ?? ""),
      firstVariantMtime: mtime,
    });
  }

  result.sort((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt));
  return result;
};

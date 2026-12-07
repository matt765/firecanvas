import { existsSync } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { config, type VariantPreset } from "@/utils/load-config";
import {
  editSection,
  markArranged,
  updateProjectFile,
  type VariantData,
  viewProjectFile,
} from "@/utils/project-file";
import {
  inferProjectMeta,
  isMissing,
  projectDir,
  type ProjectKind,
  type ProjectMeta,
  readPages,
  readProjectMeta,
  registeredPages,
  reportOnce,
  shownPages,
  variantDir,
  variantPath,
} from "@/utils/project-meta";
import { listVariants } from "@/utils/project-order";
import {
  cleanWidths,
  MAX_WIDTH,
  MIN_WIDTH,
  readPageData,
} from "@/utils/project-widths";

/**
 * One width for every variant on every page of the project, or zero to clear
 * them all, in one write. A width equal to what a variant declares is not
 * kept, as on the canvas.
 */
export const setProjectWidth = async (
  slug: string,
  width: number,
): Promise<boolean> => {
  const root = projectDir(slug);
  if (!root || !existsSync(root)) return false;
  const keep = width >= MIN_WIDTH && width <= MAX_WIDTH;

  const declared = new Map<string, VariantInfo[]>();
  const pages = registeredPages(readPages(await readProjectMeta(slug)));
  for (const page of pages) {
    const dir = variantDir(slug, page);
    if (!dir || !existsSync(dir)) continue;
    declared.set(page, keep ? await listVariantsWithMtime(slug, page) : []);
  }

  await updateProjectFile(root, (data) => {
    let changed = false;
    for (const [page, variants] of declared) {
      const section = editSection(data, page);
      if (!section) continue;
      const before = JSON.stringify(section.widths);
      if (!keep) section.widths = {};
      for (const variant of variants) {
        if (variant.width === Math.round(width)) {
          delete section.widths[variant.file];
        } else section.widths[variant.file] = Math.round(width);
      }
      if (JSON.stringify(section.widths) !== before) changed = true;
    }
    if (changed) markArranged(data);
  });
  return true;
};

export const readVariantHtml = async (
  slug: string,
  file: string,
  page = "",
): Promise<string | null> => {
  const full = variantPath(slug, file, page);
  if (!full || !existsSync(full)) return null;
  try {
    return await readFile(full, "utf8");
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", full, error);
    return null;
  }
};

export const getProjectMeta = async (
  slug: string,
): Promise<ProjectMeta | null> => {
  const meta = await readProjectMeta(slug);
  if (meta) return meta;
  const variants = await listVariants(slug);
  if (variants.length === 0) return null;
  return inferProjectMeta(slug);
};

export interface VariantViewport {
  width: number;
  height: number | null;
}

export interface VariantInfo extends VariantViewport {
  file: string;
  mtime: number;
  /** A width chosen in the canvas, kept beside what the file declares. */
  widthOverride: number | null;
  /** The whole page as the canvas last measured it at the width shown now. */
  measuredHeight: number | null;
}

const VIEWPORT_META = /<meta[^>]*firecanvas:viewport[^>]*>/i;
const VIEWPORT_CONTENT = /content=["']([^"']+)["']/i;
const VIEWPORT_SIZE = /^(\d{2,5})(?:\s*[x×]\s*(\d{2,5}))?$/;
const HEAD_CHUNK = 16384;
const HEAD_LIMIT = 65536;
const HEAD_END = /<\/head\s*>/i;
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;

const PRESETS: Record<string, VariantPreset> = config.variants.presets;

export const defaultViewport = (kind: ProjectKind): VariantViewport => {
  const size = kind === "mobile" ? config.variants.mobile : config.variants.web;
  return { width: size.width, height: size.height };
};

/**
 * Only the head of the file is read, a chunk at a time: the size declaration
 * is a meta tag, and a project can hold dozens of variants that are re-listed
 * on every request. Reading stops at the tag, after the chunk that closes the
 * head, or at HEAD_LIMIT, whichever comes first. Comments are dropped before
 * the search, and one still open at the end of a chunk counts to that end.
 */
const readViewportHint = async (file: string): Promise<string | null> => {
  let handle;
  try {
    handle = await open(file, "r");
    const chunks: Buffer[] = [];
    let total = 0;
    while (total < HEAD_LIMIT) {
      const chunk = Buffer.alloc(Math.min(HEAD_CHUNK, HEAD_LIMIT - total));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, total);
      if (bytesRead === 0) break;
      chunks.push(chunk.subarray(0, bytesRead));
      total += bytesRead;
      const text = Buffer.concat(chunks, total)
        .toString("utf8")
        .replace(HTML_COMMENT, "");
      const headEnd = text.search(HEAD_END);
      const tag = VIEWPORT_META.exec(
        headEnd === -1 ? text : text.slice(0, headEnd),
      );
      if (tag) {
        const content = VIEWPORT_CONTENT.exec(tag[0]);
        return content ? content[1] : null;
      }
      if (headEnd !== -1) break;
    }
    return null;
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", file, error);
    return null;
  } finally {
    await handle?.close();
  }
};

export const parseViewport = (
  hint: string | null,
  fallback: VariantViewport,
): VariantViewport => {
  if (!hint) return fallback;
  const key = hint.trim().toLowerCase();
  if (Object.hasOwn(PRESETS, key)) {
    const { width, height } = PRESETS[key];
    return { width, height };
  }
  const size = VIEWPORT_SIZE.exec(key);
  if (!size) return fallback;
  return { width: Number(size[1]), height: size[2] ? Number(size[2]) : null };
};

/** An unreadable date sorts as the oldest instead of breaking the sort. */
export const timeOf = (iso: string): number => Date.parse(iso) || 0;

const dateIn = (data: Record<string, unknown> | null, key: string): number =>
  typeof data?.[key] === "string" ? timeOf(data[key] as string) : 0;

/** When the order or a width last changed, kept in the project file as `arrangedAt`. */
const arrangedAt = async (slug: string): Promise<number> => {
  const root = projectDir(slug);
  return dateIn(root ? await viewProjectFile(root) : null, "arrangedAt");
};

/**
 * When what a project's card should show last changed.
 *
 * Three things decide that picture: the cover variant itself, which variant is
 * the cover, and the width it is shown at. The last two are kept as
 * `arrangedAt` - a picture older than that is a picture of something else.
 * Both the freshness check and the address the card asks for are built from
 * this one number, so they cannot disagree.
 *
 * `updatedAt` counts too. A rename or a duplicate sets it, and both move or
 * copy files with their old dates, so without it a picture left under the new
 * slug by an earlier project of that name would pass as current - and the
 * card's address would repeat one the browser already keeps for good.
 */
export const coverStamp = async (
  slug: string,
  coverMtime: number,
): Promise<number> => {
  const root = projectDir(slug);
  if (!root) return coverMtime;
  const data = await viewProjectFile(root);
  return Math.max(
    Math.trunc(coverMtime),
    Math.trunc(dateIn(data, "arrangedAt")),
    Math.trunc(dateIn(data, "updatedAt")),
  );
};

/**
 * When the project was last worked on: the newest of the recorded `updatedAt`,
 * the last change to the order or a width, and every variant on every
 * registered page, hidden ones included.
 *
 * Agents write variants straight to disk and never touch the project file, so
 * the recorded date alone would miss most of the work done on a project.
 */
export const lastUpdated = async (
  slug: string,
  recorded: string,
  lists: [string, string[]][],
): Promise<string> => {
  const when = async (file: string) => {
    try {
      return (await stat(file)).mtimeMs;
    } catch (error) {
      if (!isMissing(error)) reportOnce("read", file, error);
      return 0;
    }
  };
  const stamps: Promise<number>[] = [arrangedAt(slug)];
  for (const [page, files] of lists) {
    const dir = variantDir(slug, page);
    if (!dir) continue;
    for (const name of files) stamps.push(when(path.join(dir, name)));
  }
  const newest = (await Promise.all(stamps)).reduce(
    (max, stamp) => Math.max(max, stamp),
    timeOf(recorded),
  );
  return newest > 0 ? new Date(Math.trunc(newest)).toISOString() : recorded;
};

/** A height only becomes fixed when a variant declares one explicitly. */
const fallbackViewport = (kind: ProjectKind): VariantViewport => {
  return { width: defaultViewport(kind).width, height: null };
};

const readVariantInfo = async (
  dir: string,
  file: string,
  fallback: VariantViewport,
  data: VariantData,
): Promise<VariantInfo | null> => {
  const full = path.join(dir, file);
  try {
    const stats = await stat(full);
    const viewport = parseViewport(await readViewportHint(full), fallback);
    const widthOverride = cleanWidths(data.widths)[file] ?? null;
    const measured = data.heights[file];
    /** A reading taken before the file last changed may be of another page. */
    const current =
      measured !== undefined &&
      measured.width === (widthOverride ?? viewport.width) &&
      (measured.mtime === undefined ||
        Math.trunc(stats.mtimeMs) <= measured.mtime);
    return {
      file,
      mtime: stats.mtimeMs,
      ...viewport,
      widthOverride,
      measuredHeight: current ? measured.height : null,
    };
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", full, error);
    return null;
  }
};

/** A page takes its kind from the project it belongs to. */
export const listVariantsWithMtime = async (
  slug: string,
  page = "",
): Promise<VariantInfo[]> => {
  const dir = variantDir(slug, page);
  if (!dir) return [];
  const meta = await getProjectMeta(slug);
  const fallback = fallbackViewport(meta?.kind ?? "web");
  const files = await listVariants(slug, page);
  const data = await readPageData(slug, page);

  const infos: VariantInfo[] = [];
  for (const file of files) {
    const info = await readVariantInfo(dir, file, fallback, data);
    if (info) infos.push(info);
  }
  return infos;
};

export interface ProjectCover {
  /** The page the cover comes from, `""` for the root one. */
  page: string;
  info: VariantInfo;
}

/**
 * The first variant of the first visible page that has any: the root page,
 * then the others in tab order. `lists` holds each visible page's variants,
 * already listed by the caller.
 */
export const coverOf = async (
  slug: string,
  kind: ProjectKind,
  lists: [string, string[]][],
): Promise<ProjectCover | null> => {
  const found = lists.find(([, files]) => files.length > 0);
  const dir = found ? variantDir(slug, found[0]) : null;
  if (!found || !dir) return null;
  const [page, files] = found;
  const info = await readVariantInfo(
    dir,
    files[0],
    fallbackViewport(kind),
    await readPageData(slug, page),
  );
  return info ? { page, info } : null;
};

export const listVisiblePages = async (
  slug: string,
  meta: ProjectMeta | null,
): Promise<[string, string[]][]> => {
  const lists: [string, string[]][] = [];
  for (const page of shownPages(meta)) {
    lists.push([page, await listVariants(slug, page)]);
  }
  return lists;
};

/** The variant a project's card shows, and the page it sits on. */
export const projectCover = async (
  slug: string,
): Promise<ProjectCover | null> => {
  const meta = await getProjectMeta(slug);
  if (!meta) return null;
  return coverOf(slug, meta.kind, await listVisiblePages(slug, meta));
};

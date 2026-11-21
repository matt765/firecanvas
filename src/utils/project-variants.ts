import { existsSync } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { config, type VariantPreset } from "@/utils/config";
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
import { appendStamps, listVariants, ORDER_FILE } from "@/utils/project-order";
import {
  loadWidths,
  MAX_WIDTH,
  MIN_WIDTH,
  readVariantWidths,
  WIDTHS_FILE,
} from "@/utils/project-widths";
import { writeJson } from "@/utils/project-writes";

/**
 * One width for every variant on every page of the project, or zero to clear
 * them all. Each page's file is written once: a request per variant would read
 * and rewrite the same file over and over. A width equal to what a variant
 * declares is not kept, as on the canvas.
 */
export const setProjectWidth = async (
  slug: string,
  width: number,
): Promise<boolean> => {
  const root = projectDir(slug);
  if (!root || !existsSync(root)) return false;
  const keep = width >= MIN_WIDTH && width <= MAX_WIDTH;

  for (const page of registeredPages(readPages(await readProjectMeta(slug)))) {
    const dir = variantDir(slug, page);
    if (!dir || !existsSync(dir)) continue;
    const before = await loadWidths(dir);
    const widths: Record<string, number> = keep ? { ...before } : {};
    if (keep) {
      for (const variant of await listVariantsWithMtime(slug, page)) {
        if (variant.width === Math.round(width)) delete widths[variant.file];
        else widths[variant.file] = Math.round(width);
      }
    }
    if (JSON.stringify(widths) === JSON.stringify(before)) continue;
    await writeJson(dir, WIDTHS_FILE, widths);
  }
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

/**
 * When what a project's card should show last changed.
 *
 * Three things decide that picture: the cover variant itself, which variant is
 * the cover, and the width it is shown at. The last two live in files this app
 * writes, so their timestamps are enough - a picture older than any of them is
 * a picture of something else. Both the freshness check and the address the
 * card asks for are built from this one number, so they cannot disagree.
 *
 * `_meta.json` counts too. A rename or a duplicate writes it, and both move or
 * copy files with their old dates, so without it a picture left under the new
 * slug by an earlier project of that name would pass as current - and the
 * card's address would repeat one the browser already keeps for good.
 */
export const coverStamp = async (
  slug: string,
  coverMtime: number,
  page = "",
): Promise<number> => {
  const dir = variantDir(slug, page);
  const root = projectDir(slug);
  if (!dir || !root) return coverMtime;

  const when = async (file: string) => {
    try {
      return Math.trunc((await stat(file)).mtimeMs);
    } catch (error) {
      if (!isMissing(error)) reportOnce("read", file, error);
      return 0;
    }
  };
  const [order, widths, meta] = await Promise.all([
    when(path.join(dir, ORDER_FILE)),
    when(path.join(dir, WIDTHS_FILE)),
    when(path.join(root, "_meta.json")),
  ]);
  return Math.max(Math.trunc(coverMtime), order, widths, meta);
};

/** An unreadable date sorts as the oldest instead of breaking the sort. */
export const timeOf = (iso: string): number => Date.parse(iso) || 0;

/**
 * When the project was last worked on: the newest of the recorded `updatedAt`
 * and every file that decides what its variants show - the variants, their
 * order and their widths - on every registered page, hidden ones included.
 *
 * Agents write variants straight to disk and never touch `_meta.json`, so the
 * recorded date alone would miss most of the work done on a project.
 */
export const lastUpdated = async (
  slug: string,
  recorded: string,
  lists: [string, string[]][],
): Promise<string> => {
  const when = async (file: string) => {
    try {
      const stamp = (await stat(file)).mtimeMs;
      return appendStamps.get(file) === stamp ? 0 : stamp;
    } catch (error) {
      if (!isMissing(error)) reportOnce("read", file, error);
      return 0;
    }
  };
  const stamps: Promise<number>[] = [];
  for (const [page, files] of lists) {
    const dir = variantDir(slug, page);
    if (!dir) continue;
    for (const name of [...files, ORDER_FILE, WIDTHS_FILE]) {
      stamps.push(when(path.join(dir, name)));
    }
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
  widths: Record<string, number>,
): Promise<VariantInfo | null> => {
  const full = path.join(dir, file);
  try {
    const stats = await stat(full);
    const viewport = parseViewport(await readViewportHint(full), fallback);
    return {
      file,
      mtime: stats.mtimeMs,
      ...viewport,
      widthOverride: widths[file] ?? null,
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
  const widths = await readVariantWidths(slug, page);
  const meta = await getProjectMeta(slug);
  const fallback = fallbackViewport(meta?.kind ?? "web");
  const files = await listVariants(slug, page);

  const infos: VariantInfo[] = [];
  for (const file of files) {
    const info = await readVariantInfo(dir, file, fallback, widths);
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
    await readVariantWidths(slug, page),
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

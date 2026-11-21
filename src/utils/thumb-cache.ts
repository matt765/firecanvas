import { createHash } from "node:crypto";
import {
  mkdir,
  open,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import { config } from "@/utils/config";
import { isMissing, reportOnce } from "@/utils/project-meta";
import { isValidSlug, PROJECTS_DIR } from "@/utils/projects";

/** `_` keeps the cache out of the project listing and out of /variant. */
export const THUMBS_FOLDER = "_thumbs";
const THUMBS_DIR = path.join(PROJECTS_DIR, THUMBS_FOLDER);

/** A picture of one variant at reference width; the card crops it from the top. */
export const THUMB_WIDTH = 1440;
export const THUMB_HEIGHT = 900;

/** Room for a full-width sheet as PNG, well above what a card ever needs. */
export const MAX_THUMB_BYTES = 8 * 1024 * 1024;

/** Matches the project list: below this a variant is a screen, not a page. */
const NARROW_WIDTH = 800;
const TILE_RATIO = 9 / 16;

/**
 * Whether the picture of a cover comes out taller than it is wide. A screen is
 * drawn whole at its declared height and a page as a 16:9 strip, so the answer
 * follows from that size rather than from the width alone: a narrow variant
 * declared wider than tall is drawn in landscape.
 */
export const expectsPortrait = (
  width: number,
  declaredHeight: number | null,
): boolean => {
  const height =
    width < NARROW_WIDTH
      ? (declaredHeight ?? config.variants.mobile.height)
      : Math.round(width * TILE_RATIO);
  return height > width;
};

/**
 * Raised when pictures of screens change for good. Pictures of the old kind
 * have the same size and a date that still counts as fresh, so nothing else
 * can tell them apart: the name of the file moves on, and so does the address,
 * which a browser keeps for a year.
 */
const SCREEN_REVISION = 1;

const revisionOf = (width: number): number =>
  width < NARROW_WIDTH ? SCREEN_REVISION : 0;

/**
 * The card shows whichever variant comes first, and reordering changes which
 * one that is. Keying the cache on the slug alone would then serve the picture
 * of the previous cover, which freshness cannot catch: the cache is newer than
 * the file it now has to render.
 */
export const thumbFile = (
  slug: string,
  file: string,
  width: number = THUMB_WIDTH,
): string | null => {
  if (!isValidSlug(slug)) return null;
  const revision = revisionOf(width);
  const stamp = createHash("sha1")
    .update(revision ? `${file}#${revision}` : file)
    .digest("hex")
    .slice(0, 8);
  return path.join(THUMBS_DIR, `${slug}-${stamp}.png`);
};

/** The `v` of a picture's address, for a cover of this stamp and width. */
export const thumbVersion = (stamp: number, width: number): number =>
  stamp + revisionOf(width);

/**
 * Removes every picture `thumbFile` named for this project. The stamp has a
 * fixed length, so `landing` cannot take the pictures of `landing-2` along.
 * A picture that stays behind is only reported: it must not stop a delete.
 */
export const removeThumbs = async (slug: string): Promise<void> => {
  if (!isValidSlug(slug)) return;
  const own = new RegExp(`^${slug}-[0-9a-f]{8}\\.png$`);
  let names: string[];
  try {
    names = await readdir(THUMBS_DIR);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Could not read ${THUMBS_DIR}:`, error);
    }
    return;
  }
  for (const name of names.filter((entry) => own.test(entry))) {
    try {
      await rm(path.join(THUMBS_DIR, name), { force: true });
    } catch (error) {
      console.error(`Could not remove the picture ${name}:`, error);
    }
  }
};

/**
 * Reads the size out of a PNG header, which is the first thing after the
 * signature and always in the same place.
 */
const pngSize = async (
  file: string,
): Promise<{ width: number; height: number } | null> => {
  let handle;
  try {
    handle = await open(file, "r");
    const head = Buffer.alloc(24);
    const { bytesRead } = await handle.read(head, 0, 24, 0);
    if (bytesRead < 24) return null;
    return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", file, error);
    return null;
  } finally {
    await handle?.close().catch((error: unknown) => {
      console.error(error);
    });
  }
};

/**
 * A picture is current when it is newer than everything that decides what it
 * should show - and when it is the right shape.
 *
 * The shape matters because dates alone can be beaten: any picture written
 * later looks newer, whatever it holds, so one drawn by a page that had not yet
 * heard about a change would be kept for good. A card showing a phone expects a
 * picture taller than it is wide, and a page-width one expects the opposite;
 * either way, a mismatch means the picture is of something else.
 */
export const isFreshThumb = async (
  file: string,
  sourceMtime: number,
  expectPortrait?: boolean,
): Promise<boolean> => {
  try {
    const stats = await stat(file);
    if (stats.size === 0 || stats.mtimeMs < sourceMtime) return false;
    if (expectPortrait === undefined) return true;

    const size = await pngSize(file);
    if (!size) return true;
    return size.height > size.width === expectPortrait;
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", file, error);
    return false;
  }
};

/** Two pictures written at once must not share a temporary file. */
let tempCounter = 0;

/**
 * Written through a temporary name: a card asking for the picture while it is
 * still being written would otherwise get a truncated file and cache it.
 */
export const writeThumb = async (
  target: string,
  bytes: Uint8Array,
): Promise<void> => {
  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${tempCounter++}.tmp`;
  try {
    await writeFile(temp, bytes);
    await rm(target, { force: true }).catch((error: unknown) => {
      console.error(error);
    });
    await rename(temp, target);
  } finally {
    await rm(temp, { force: true }).catch((error: unknown) => {
      console.error(error);
    });
  }
};

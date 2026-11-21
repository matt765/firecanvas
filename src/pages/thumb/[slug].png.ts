import { readFile } from "node:fs/promises";

import type { APIRoute } from "astro";

import {
  serverShotsEnabled,
  shoot,
  THUMBNAIL_ENGINE_COOKIE,
  thumbnailEngine,
} from "@/utils/browser-shot";
import { config } from "@/utils/config";
import { fromThisApp, methodNotAllowed } from "@/utils/http";
import { isMissing } from "@/utils/project-meta";
import {
  coverStamp,
  isValidSlug,
  projectCover,
  projectRelativePath,
} from "@/utils/projects";
import {
  expectsPortrait,
  isFreshThumb,
  MAX_THUMB_BYTES,
  thumbFile,
  writeThumb,
} from "@/utils/thumb-cache";

/** Matches the project list: below this a variant is a screen, not a page. */
const NARROW_WIDTH = 800;
const TILE_RATIO = 9 / 16;

/**
 * Whether the cover moved on while it was being drawn: saved again, swapped
 * for another variant or resized. The picture would otherwise be filed as
 * current, being newer than the change it does not show.
 */
const coverMoved = async (
  slug: string,
  variant: string,
  stamp: number,
): Promise<boolean> => {
  try {
    const cover = await projectCover(slug);
    if (!cover) return true;
    return (
      projectRelativePath(cover.page, cover.info.file) !== variant ||
      (await coverStamp(slug, cover.info.mtime, cover.page)) !== stamp
    );
  } catch (error) {
    console.error(`Could not check the cover of ${slug}:`, error);
    return true;
  }
};

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });

/**
 * Renders the variant with the browser the setting points at and keeps the
 * result. Only reached when the setting is on and a browser was found; without
 * that this route never generates anything and the page draws its own.
 */
const draw = async (
  origin: string,
  slug: string,
  variant: string,
  target: string,
  width: number,
  declaredHeight: number | null,
  stamp: number,
): Promise<Uint8Array<ArrayBuffer> | null> => {
  /**
   * A screen is rendered whole, at its own height; a page gets the strip the
   * card shows. Rendering a phone into a wide, shallow window would crop it to
   * its top quarter, which is not what the card is going to show.
   */
  const narrow = width < NARROW_WIDTH;
  const height = narrow
    ? (declaredHeight ?? config.variants.mobile.height)
    : Math.round(width * TILE_RATIO);
  const inside = variant.split("/").map(encodeURIComponent).join("/");
  /** A window will not go down to a phone's width; naming the screen does. */
  const screen = narrow ? `?vw=${width}&vh=${height}` : "";
  const address = `${origin}/variant/${encodeURIComponent(slug)}/${inside}${screen}`;

  const bytes = await shoot(address, width, height);
  if (!bytes || bytes.length === 0 || bytes.length > MAX_THUMB_BYTES) {
    return null;
  }
  if (await coverMoved(slug, variant, stamp)) return bytes;
  await writeThumb(target, bytes).catch((error: unknown) => {
    console.error(`Could not save the thumbnail of ${slug}:`, error);
  });
  return bytes;
};

/**
 * Hands over a saved picture. Which side drew it depends on the setting: with
 * an external browser configured this route renders the ones it is missing,
 * otherwise the card falls back to the variant in a frame and the page draws
 * its own - either way what arrives here is a file on disk.
 */
export const GET: APIRoute = async ({ params, request, url, cookies }) => {
  const slug = params.slug;
  if (!slug || !isValidSlug(slug)) return notFound();

  const cover = await projectCover(slug);
  if (!cover) return notFound();
  const variant = cover.info;
  const coverPath = projectRelativePath(cover.page, variant.file);

  const shown = variant.widthOverride ?? variant.width;
  const file = thumbFile(slug, coverPath, shown);
  if (!file) return notFound();

  /** Sized the way the card is: a width chosen on the canvas drops the declared height. */
  const height = variant.widthOverride ? null : variant.height;
  const stamp = await coverStamp(slug, variant.mtime, cover.page);

  let bytes: Uint8Array<ArrayBuffer> | null = null;
  if (await isFreshThumb(file, stamp, expectsPortrait(shown, height))) {
    const saved = await readFile(file).catch((error: unknown) => {
      if (!isMissing(error)) console.error(error);
      return null;
    });
    if (saved) bytes = new Uint8Array(saved);
  } else if (
    fromThisApp(request) &&
    serverShotsEnabled(
      thumbnailEngine(cookies.get(THUMBNAIL_ENGINE_COOKIE)?.value),
    )
  ) {
    bytes = await draw(url.origin, slug, coverPath, file, shown, height, stamp);
  }
  if (!bytes) return notFound();

  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": url.searchParams.has("v")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    },
  });
};

export const ALL = methodNotAllowed(["GET"], GET);

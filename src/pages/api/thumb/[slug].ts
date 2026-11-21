import type { APIRoute } from "astro";

import { methodNotAllowed, serverError } from "@/utils/http";
import {
  coverStamp,
  getProjectMeta,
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

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const isPng = (bytes: Uint8Array): boolean =>
  bytes.length >= PNG_SIGNATURE.length &&
  PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);

/**
 * Keeps a picture the project list drew of a card's cover.
 *
 * The page says which variant it drew and at what width; either can have moved
 * on while the picture was being taken, and a picture of the old state would
 * otherwise be kept as the current one, so a mismatch is turned away with 409.
 */
export const POST: APIRoute = async ({ params, request, url }) => {
  try {
    const slug = params.slug;
    if (!slug || !isValidSlug(slug)) {
      return new Response("Invalid slug", { status: 400 });
    }

    const declared = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(declared) && declared > MAX_THUMB_BYTES) {
      return new Response("Picture too large", { status: 413 });
    }

    const bytes = new Uint8Array(
      await request.arrayBuffer().catch((error: unknown) => {
        console.error("Could not read the thumbnail:", error);
        return new ArrayBuffer(0);
      }),
    );
    if (bytes.length === 0) {
      return new Response("Expected a picture", { status: 400 });
    }
    if (bytes.length > MAX_THUMB_BYTES) {
      return new Response("Picture too large", { status: 413 });
    }
    if (!isPng(bytes)) {
      return new Response("Expected a PNG", { status: 415 });
    }

    if (!(await getProjectMeta(slug))) {
      return new Response("Project not found", { status: 404 });
    }
    const cover = await projectCover(slug);
    if (!cover) return new Response("No cover to draw", { status: 409 });
    const variant = cover.info;
    const coverPath = projectRelativePath(cover.page, variant.file);
    const shown = variant.widthOverride ?? variant.width;

    const drawnFile = url.searchParams.get("file");
    if (drawnFile && drawnFile !== coverPath) {
      return new Response("The cover has changed", { status: 409 });
    }
    const drawnWidth = Number(url.searchParams.get("width"));
    if (drawnWidth > 0 && drawnWidth !== shown) {
      return new Response("The cover width has changed", { status: 409 });
    }
    /** The cover's modification time the page drew from, when it says. */
    const drawnMtime = Number(url.searchParams.get("mtime"));
    if (drawnMtime > 0 && drawnMtime !== Math.trunc(variant.mtime)) {
      return new Response("The cover file has changed", { status: 409 });
    }

    const target = thumbFile(slug, coverPath, shown);
    if (!target) return new Response("Invalid slug", { status: 400 });

    /** Another tab may have filed the same picture first; that one stays. */
    const fresh = await isFreshThumb(
      target,
      await coverStamp(slug, variant.mtime, cover.page),
      expectsPortrait(shown, variant.widthOverride ? null : variant.height),
    );
    if (fresh) return new Response(null, { status: 204 });

    await writeThumb(target, bytes);
    return new Response(null, { status: 204 });
  } catch (error) {
    return serverError(
      `Could not save the thumbnail of ${params.slug}:`,
      error,
    );
  }
};

export const ALL = methodNotAllowed(["POST"]);

import { existsSync } from "node:fs";
import path from "node:path";

import type { APIRoute } from "astro";

import { methodNotAllowed, unreadableBody } from "@/utils/http";
import { saveFailed } from "@/utils/project-actions";
import {
  isValidSlug,
  isValidVariantFile,
  MAX_WIDTH,
  MIN_WIDTH,
  resolvePage,
  setProjectWidth,
  setVariantWidth,
  variantDir,
} from "@/utils/projects";

/** Zero clears the width; anything else has to be one the dialog would accept. */
const isWidth = (width: unknown): width is number =>
  typeof width === "number" &&
  (width === 0 || (width >= MIN_WIDTH && width <= MAX_WIDTH));

const WIDTH_MESSAGE = `Width must be 0 or between ${MIN_WIDTH} and ${MAX_WIDTH}`;

/**
 * Records the width one variant is shown at, or clears it with a zero.
 *
 * It is kept beside the project rather than inside the variant: a width picked
 * to look at a design is not the width the design was written for, and the app
 * never edits a variant's own markup. The body's optional `page` names the
 * page the variant is on; without it, the project folder.
 */
export const PUT: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const file = (body as { file?: unknown } | null)?.file;
  const width = (body as { width?: unknown } | null)?.width;

  /** `all: true` sets every variant on every page at once, or clears them with a zero. */
  if ((body as { all?: unknown } | null)?.all === true) {
    if (typeof width !== "number") {
      return new Response("Expected a width", { status: 400 });
    }
    if (!isWidth(width)) return new Response(WIDTH_MESSAGE, { status: 400 });
    try {
      const done = await setProjectWidth(slug, width);
      if (!done) return new Response("Project not found", { status: 404 });
      return new Response(null, { status: 204 });
    } catch (error) {
      return saveFailed(
        `Could not save the widths of "${slug}":`,
        "The project's _project.json",
        error,
      );
    }
  }

  if (typeof file !== "string" || typeof width !== "number") {
    return new Response("Expected a file name and a width", { status: 400 });
  }
  if (!isValidVariantFile(file)) {
    return new Response("Invalid file", { status: 400 });
  }
  if (!isWidth(width)) return new Response(WIDTH_MESSAGE, { status: 400 });
  const requested = (body as { page?: unknown }).page;
  if (requested !== undefined && typeof requested !== "string") {
    return new Response("Invalid page", { status: 400 });
  }
  const page = await resolvePage(slug, requested);
  if (page === null) return new Response("Page not found", { status: 404 });

  const dir = variantDir(slug, page);
  if (!dir || !existsSync(dir)) {
    return new Response("Project not found", { status: 404 });
  }
  if (!existsSync(path.join(dir, file))) {
    return new Response("Variant not found", { status: 404 });
  }

  /** A folder that refuses the write costs the choice, not the canvas. */
  try {
    const widths = await setVariantWidth(slug, file, width, page);
    if (!widths) return new Response("Project not found", { status: 404 });
    return Response.json({ widths });
  } catch (error) {
    return saveFailed(
      `Could not save the width of ${file} in "${slug}":`,
      "The project's _project.json",
      error,
    );
  }
};

export const ALL = methodNotAllowed(["PUT"]);

import type { APIRoute } from "astro";

import { methodNotAllowed, unreadableBody } from "@/utils/http";
import { saveFailed } from "@/utils/project-actions";
import { isValidSlug, recordHeights, resolvePage } from "@/utils/projects";

/** A request names a page's worth of variants at most. */
const MAX_ENTRIES = 1000;

type Sizes = Record<string, { width: number; height: number }>;

const readSizes = (value: unknown): Sizes | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const sizes: Sizes = {};
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > MAX_ENTRIES) return null;
  for (const [file, size] of entries) {
    if (!size || typeof size !== "object") return null;
    const { width, height } = size as Record<string, unknown>;
    if (typeof width !== "number" || typeof height !== "number") return null;
    sizes[file] = { width, height };
  }
  return sizes;
};

/**
 * Records the heights the canvas measured, each with the width it was measured
 * at, so the next visit - in any browser - draws every frame at its page's
 * height from the first paint. The body's optional `page` names the page; a
 * file that is not there, or a size out of range, is left out quietly.
 */
export const PUT: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const heights = readSizes((body as { heights?: unknown } | null)?.heights);
  if (!heights) {
    return new Response("Expected heights by file name", { status: 400 });
  }
  const requested = (body as { page?: unknown }).page;
  if (requested !== undefined && typeof requested !== "string") {
    return new Response("Invalid page", { status: 400 });
  }
  const page = await resolvePage(slug, requested);
  if (page === null) return new Response("Page not found", { status: 404 });

  try {
    const done = await recordHeights(slug, page, heights);
    if (!done) return new Response("Project not found", { status: 404 });
    return new Response(null, { status: 204 });
  } catch (error) {
    return saveFailed(
      `Could not save the heights of "${slug}":`,
      "The project's _project.json",
      error,
    );
  }
};

export const ALL = methodNotAllowed(["PUT"]);

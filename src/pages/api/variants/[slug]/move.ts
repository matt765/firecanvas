import type { APIRoute } from "astro";

import { methodNotAllowed, unreadableBody } from "@/utils/http";
import { moveNotesToPage } from "@/utils/notes";
import { moveVariant, saveFailed } from "@/utils/project-actions";
import { isValidSlug, isValidVariantFile, resolvePage } from "@/utils/projects";

/**
 * Moves a variant to another page of its project. As on the variant's own
 * route, `file` and `page` name it in the query; the body's `to` names the page
 * it goes to, with `""` for the root one.
 */
export const POST: APIRoute = async ({ params, request, url }) => {
  const slug = params.slug;
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) return new Response("Invalid slug", { status: 400 });

  const file = url.searchParams.get("file") ?? "";
  if (!isValidVariantFile(file)) {
    return new Response("Invalid file", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const to = (body as { to?: unknown } | null)?.to;
  if (typeof to !== "string") {
    return new Response("Expected a page to move to", { status: 400 });
  }

  try {
    const from = await resolvePage(slug, url.searchParams.get("page"));
    const target = await resolvePage(slug, to);
    if (from === null || target === null) {
      return new Response("Page not found", { status: 404 });
    }

    /** The move has happened; notes that fail to follow must not undo it. */
    const moved = await moveVariant(slug, file, from, target, () =>
      moveNotesToPage(slug, file, from, target).catch((error: unknown) => {
        console.error("Could not move the notes to the new page:", error);
      }),
    );
    if (moved === null) {
      return new Response("Variant not found", { status: 404 });
    }
    return Response.json({ file: moved });
  } catch (error) {
    return saveFailed("Could not move the variant:", "The variant", error);
  }
};

export const ALL = methodNotAllowed(["POST"]);

import type { APIRoute } from "astro";

import { methodNotAllowed, unreadableBody } from "@/utils/http";
import { saveFailed } from "@/utils/project-actions";
import {
  isValidSlug,
  resolvePage,
  setVariantOrder,
} from "@/utils/projects";

/**
 * Replaces the variant order of one page with the one the canvas now shows.
 * The body's optional `page` names the page; without it, the project folder.
 */
export const PUT: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const field = (body as { order?: unknown } | null)?.order;
  if (
    !Array.isArray(field) ||
    !field.every((entry): entry is string => typeof entry === "string")
  ) {
    return new Response("Expected an array of variant names", { status: 400 });
  }
  const requested = (body as { page?: unknown }).page;
  if (requested !== undefined && typeof requested !== "string") {
    return new Response("Invalid page", { status: 400 });
  }
  const page = await resolvePage(slug, requested);
  if (page === null) return new Response("Page not found", { status: 404 });

  /** A folder that refuses the write costs the arrangement, not the canvas. */
  try {
    const order = await setVariantOrder(slug, field, page);
    if (!order) {
      return new Response("Project not found", { status: 404 });
    }
    return Response.json({ order });
  } catch (error) {
    return saveFailed(
      `Could not save the order of "${slug}":`,
      "The project's _project.json",
      error,
    );
  }
};

export const ALL = methodNotAllowed(["PUT"]);

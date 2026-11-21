import type { APIRoute } from "astro";

import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import {
  ConflictError,
  isValidSlug,
  setProjectLayout,
} from "@/utils/projects";

export const PUT: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const layout = (body as { layout?: unknown } | null)?.layout;
  if (layout !== "canvas" && layout !== "single") {
    return new Response("Invalid layout", { status: 400 });
  }

  try {
    const meta = await setProjectLayout(slug, layout);
    if (!meta) return new Response("Project not found", { status: 404 });
    return Response.json({ layout: meta.layout });
  } catch (error) {
    if (error instanceof ConflictError) {
      return new Response(error.message, { status: 409 });
    }
    return serverError(`Could not save the layout of "${slug}":`, error);
  }
};

export const ALL = methodNotAllowed(["PUT"]);

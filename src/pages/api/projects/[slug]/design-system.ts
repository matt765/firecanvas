import type { APIRoute } from "astro";

import { designSystemExists } from "@/utils/design-systems";
import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import { inUseMessage, isInUse } from "@/utils/project-actions";
import { setProjectDesign } from "@/utils/project-design";
import { ConflictError, isValidSlug } from "@/utils/projects";

/**
 * Copies a catalog style into the project as its DESIGN.md, or removes that
 * copy with null. The file in the project is what the agent reads; the app
 * keeps no record of the choice anywhere else. The project's own DESIGN.md is
 * replaced or removed only with `replaceOwn: true`, which the picker sends
 * once the user has confirmed it.
 */
export const PUT: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const fields = body as { id?: unknown; replaceOwn?: unknown } | null;
  const id = fields?.id;
  if (id !== null && typeof id !== "string") {
    return new Response("Expected an id or null", { status: 400 });
  }
  const replaceOwn = fields?.replaceOwn === true;

  try {
    if (id !== null && !(await designSystemExists(id))) {
      return new Response("Unknown design system", { status: 404 });
    }
    const design = await setProjectDesign(slug, id, replaceOwn);
    if (!design) return new Response("Project not found", { status: 404 });
    return Response.json({
      designSystem: design.kind === "catalog" ? design.id : null,
    });
  } catch (error) {
    if (error instanceof ConflictError) {
      return new Response(error.message, { status: 409 });
    }
    if (isInUse(error)) {
      return new Response(
        inUseMessage("The project's DESIGN.md", "saved"),
        { status: 409 },
      );
    }
    return serverError(`Could not save the design system of "${slug}":`, error);
  }
};

export const ALL = methodNotAllowed(["PUT"]);

import type { APIRoute } from "astro";

import { methodNotAllowed, serverError } from "@/utils/http";
import { PROJECT_NAME_MAX, PROJECT_NAME_MIN } from "@/utils/names";
import {
  ConflictError,
  createProject,
  isValidSlug,
  type ProjectKind,
  type ProjectLayout,
} from "@/utils/projects";
import { NO_SLUG_MESSAGE, slugify } from "@/utils/slugify";

export const POST: APIRoute = async ({ request, redirect }) => {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error) {
    console.error("Could not read the new project form:", error);
    return new Response("Expected form data", { status: 400 });
  }
  const name = formData.get("name")?.toString().trim();
  const layout = formData.get("layout")?.toString() as
    ProjectLayout | undefined;
  /**
   * Every variant declares its own size, so a project no longer picks one for
   * them. The field stays on existing projects, where it still supplies the
   * fallback for a variant that declared none.
   */
  const kind: ProjectKind = "web";

  if (!name || name.length < PROJECT_NAME_MIN) {
    return new Response(
      `Project name must be at least ${PROJECT_NAME_MIN} characters`,
      { status: 400 },
    );
  }
  if (name.length > PROJECT_NAME_MAX) {
    return new Response(
      `Project name must be at most ${PROJECT_NAME_MAX} characters`,
      { status: 400 },
    );
  }
  if (layout !== "canvas" && layout !== "single") {
    return new Response("Invalid layout", { status: 400 });
  }

  const slug = slugify(name);
  if (!isValidSlug(slug)) {
    return new Response(NO_SLUG_MESSAGE, {
      status: 400,
    });
  }

  try {
    await createProject({ slug, name, kind, layout });
  } catch (error) {
    if (error instanceof ConflictError) {
      return new Response(error.message, { status: 409 });
    }
    return serverError(`Could not create the project "${slug}":`, error);
  }

  if (request.headers.get("Accept")?.includes("application/json")) {
    return Response.json({ slug }, { status: 201 });
  }
  return redirect("/");
};

export const ALL = methodNotAllowed(["POST"]);

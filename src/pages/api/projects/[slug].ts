import type { APIRoute } from "astro";

import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import { PROJECT_NAME_MAX, PROJECT_NAME_MIN } from "@/utils/names";
import {
  ConflictError,
  deleteProject,
  duplicateProject,
  isValidSlug,
  renameProject,
} from "@/utils/projects";
import { removeThumbs } from "@/utils/thumb-cache";
import { pauseProject } from "@/utils/watcher";

/** A refusal answers with 409; anything else is a failure, logged under `action`. */
const conflict = (error: unknown, action: string): Response => {
  if (error instanceof ConflictError) {
    return new Response(error.message, { status: 409 });
  }
  return serverError(`Could not ${action} the project:`, error);
};

export const DELETE: APIRoute = async ({ params }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }
  /** Windows refuses to remove a folder while a subfolder of it is watched. */
  const resume = pauseProject(slug);
  try {
    const ok = await deleteProject(slug);
    if (!ok) {
      return new Response("Project not found", { status: 404 });
    }
    await removeThumbs(slug);
    return new Response(null, { status: 204 });
  } catch (error) {
    return conflict(error, "delete");
  } finally {
    resume();
  }
};

/** Renames the project, which renames its folder and changes its slug. */
export const PATCH: APIRoute = async ({ params, request }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  const body: unknown = await request.json().catch(unreadableBody);
  const field = (body as { name?: unknown } | null)?.name;
  const name = typeof field === "string" ? field.trim() : "";
  if (name.length < PROJECT_NAME_MIN) {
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

  const resume = pauseProject(slug);
  try {
    const meta = await renameProject(slug, name);
    if (!meta) {
      return new Response("Project not found", { status: 404 });
    }
    if (meta.slug !== slug) {
      try {
        await removeThumbs(slug);
      } catch (error) {
        console.error(`Could not remove the pictures of "${slug}":`, error);
      }
    }
    return Response.json({ slug: meta.slug, name: meta.name });
  } catch (error) {
    return conflict(error, "rename");
  } finally {
    resume();
  }
};

/** Copies the project, variants and all, into a new folder beside it. */
export const POST: APIRoute = async ({ params }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }

  try {
    const meta = await duplicateProject(slug);
    if (!meta) {
      return new Response("Project not found", { status: 404 });
    }
    return Response.json({ slug: meta.slug, name: meta.name }, { status: 201 });
  } catch (error) {
    return conflict(error, "duplicate");
  }
};

export const ALL = methodNotAllowed(["DELETE", "PATCH", "POST"]);

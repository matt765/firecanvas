import type { APIRoute } from "astro";

import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import {
  createPage,
  PageError,
  removePage,
  renamePage,
  reorderPages,
  setPagesEnabled,
} from "@/utils/pages";
import {
  ConflictError,
  getProjectMeta,
  isValidSlug,
  listVariants,
  projectCover,
  type ProjectPages,
  readPages,
  shownPages,
} from "@/utils/projects";
import { removeThumbs } from "@/utils/thumb-cache";
import { pauseProject } from "@/utils/watcher";

const checkSlug = (slug: string | undefined): string | Response => {
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }
  return slug;
};

const readName = async (request: Request): Promise<string | Response> => {
  const body: unknown = await request.json().catch(unreadableBody);
  const name = (body as { name?: unknown } | null)?.name;
  if (typeof name !== "string") {
    return new Response("Expected a page name", { status: 400 });
  }
  return name;
};

const projectNotFound = () =>
  new Response("Project not found", { status: 404 });

/** A refused change answers with its own status; anything else is a failed write. */
const failed = (error: unknown): Response => {
  if (error instanceof PageError) {
    return new Response(error.message, { status: error.status });
  }
  if (error instanceof ConflictError) {
    return new Response(error.message, { status: 409 });
  }
  return serverError("Could not save the pages:", error);
};

const answer = (pages: ProjectPages | null): Response =>
  pages ? Response.json({ pages }) : projectNotFound();

/**
 * The pages the project's view shows, root first, each with how many variants
 * it holds.
 */
export const GET: APIRoute = async ({ params }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;

  try {
    const meta = await getProjectMeta(slug);
    if (!meta) return projectNotFound();

    const pages = readPages(meta);
    const names = new Map(pages.list.map((entry) => [entry.dir, entry.name]));
    const tabs: { dir: string; name: string; count: number }[] = [];
    for (const dir of shownPages(meta)) {
      tabs.push({
        dir,
        name: dir ? (names.get(dir) ?? dir) : pages.rootName,
        count: (await listVariants(slug, dir)).length,
      });
    }
    return Response.json(
      { tabs },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return serverError(`Could not read the pages of "${slug}":`, error);
  }
};

/** With `order`, puts the tabs after the root page in that order. */
export const PUT: APIRoute = async ({ params, request }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;

  const body: unknown = await request.json().catch(unreadableBody);
  const order = (body as { order?: unknown } | null)?.order;
  if (order !== undefined) {
    if (
      !Array.isArray(order) ||
      !order.every((dir): dir is string => typeof dir === "string")
    ) {
      return new Response("Expected an array of page folders", { status: 400 });
    }
    try {
      return answer(await reorderPages(slug, order));
    } catch (error) {
      return failed(error);
    }
  }

  const enabled = (body as { enabled?: unknown } | null)?.enabled;
  if (typeof enabled !== "boolean") {
    return new Response("Expected a boolean for enabled", { status: 400 });
  }

  try {
    return answer(await setPagesEnabled(slug, enabled));
  } catch (error) {
    return failed(error);
  }
};

/** Adds a page at the end of the tabs, in a folder named after it. */
export const POST: APIRoute = async ({ params, request }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const name = await readName(request);
  if (name instanceof Response) return name;

  try {
    const created = await createPage(slug, name);
    if (!created) return projectNotFound();
    return Response.json(created, { status: 201 });
  } catch (error) {
    return failed(error);
  }
};

/** Renames the tab of `?dir=`, or of the root page without it. */
export const PATCH: APIRoute = async ({ params, request, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const name = await readName(request);
  if (name instanceof Response) return name;

  try {
    return answer(await renamePage(slug, url.searchParams.get("dir"), name));
  } catch (error) {
    return failed(error);
  }
};

/** Moves the folder of `?dir=`, with all it holds, to the trash and drops its tab. */
export const DELETE: APIRoute = async ({ params, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const dir = url.searchParams.get("dir");
  if (!dir) {
    return new Response("The root page cannot be deleted", { status: 400 });
  }

  /** Windows refuses to move a folder while it is being watched. */
  const resume = pauseProject(slug);
  try {
    const cover = await projectCover(slug);
    const pages = await removePage(slug, dir);
    /** The card's picture shows a variant that no longer exists. */
    if (pages && cover?.page === dir) await removeThumbs(slug);
    return answer(pages);
  } catch (error) {
    return failed(error);
  } finally {
    resume();
  }
};

export const ALL = methodNotAllowed(["DELETE", "GET", "PATCH", "POST", "PUT"], GET);

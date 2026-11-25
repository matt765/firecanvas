import { existsSync } from "node:fs";

import type { APIRoute } from "astro";

import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import {
  addNote,
  deleteNote,
  listNotes,
  parseNoteInput,
  parseNotePatch,
  updateNote,
} from "@/utils/notes";
import { inUseMessage, isInUse } from "@/utils/project-actions";
import {
  ConflictError,
  isValidSlug,
  isValidVariantFile,
  projectFullPath,
  resolvePage,
} from "@/utils/projects";

const checkSlug = (slug: string | undefined): string | Response => {
  if (!slug) return new Response("Missing slug", { status: 400 });
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }
  return slug;
};

/** `?page=` picks the page whose notes these are; without it, the project folder's. */
const checkPage = async (slug: string, url: URL): Promise<string | Response> => {
  const page = await resolvePage(slug, url.searchParams.get("page"));
  if (page === null) return new Response("Page not found", { status: 404 });
  return page;
};

const checkId = (url: URL): string | Response => {
  const id = url.searchParams.get("id") ?? "";
  if (!id) return new Response("Missing id", { status: 400 });
  return id;
};

/** A project file that cannot be read or written costs the note, not the canvas. */
const failed = (action: string, error: unknown): Response => {
  if (isInUse(error)) {
    const outcome = action === "read" ? "read" : "saved";
    const message = inUseMessage("The project's _project.json", outcome);
    console.error(message, error);
    return new Response(message, { status: 409 });
  }
  if (error instanceof ConflictError) {
    console.error(error.message, error);
    return new Response(error.message, { status: 409 });
  }
  return serverError(`Could not ${action} the notes:`, error);
};

const projectNotFound = () =>
  new Response("Project not found", { status: 404 });

const projectExists = (slug: string): boolean => {
  const dir = projectFullPath(slug);
  return dir !== "" && existsSync(dir);
};
const noteNotFound = () => new Response("Note not found", { status: 404 });

/** Lists the project's notes, or one variant's with `?file=`. */
export const GET: APIRoute = async ({ params, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;

  const file = url.searchParams.get("file");
  if (file !== null && !isValidVariantFile(file)) {
    return new Response("Invalid file", { status: 400 });
  }
  const page = await checkPage(slug, url);
  if (page instanceof Response) return page;

  try {
    const notes = await listNotes(slug, file ?? undefined, page);
    if (!notes) return projectNotFound();
    return Response.json({ notes });
  } catch (error) {
    return failed("read", error);
  }
};

export const POST: APIRoute = async ({ params, request, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const page = await checkPage(slug, url);
  if (page instanceof Response) return page;

  const body: unknown = await request.json().catch(unreadableBody);
  const input = parseNoteInput(body);
  if (typeof input === "string") {
    return new Response(input, { status: 400 });
  }

  try {
    const note = await addNote(slug, input, page);
    if (note === "no-project") return projectNotFound();
    if (note === "no-variant") {
      return new Response("Variant not found", { status: 404 });
    }
    return Response.json({ note }, { status: 201 });
  } catch (error) {
    return failed("save", error);
  }
};

export const PATCH: APIRoute = async ({ params, request, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const id = checkId(url);
  if (id instanceof Response) return id;
  if (!projectExists(slug)) return projectNotFound();
  const page = await checkPage(slug, url);
  if (page instanceof Response) return page;

  const body: unknown = await request.json().catch(unreadableBody);
  const patch = parseNotePatch(body);
  if (typeof patch === "string") {
    return new Response(patch, { status: 400 });
  }

  try {
    const note = await updateNote(slug, id, patch, page);
    return note ? Response.json({ note }) : noteNotFound();
  } catch (error) {
    return failed("save", error);
  }
};

export const DELETE: APIRoute = async ({ params, url }) => {
  const slug = checkSlug(params.slug);
  if (slug instanceof Response) return slug;
  const id = checkId(url);
  if (id instanceof Response) return id;
  if (!projectExists(slug)) return projectNotFound();
  const page = await checkPage(slug, url);
  if (page instanceof Response) return page;

  try {
    const ok = await deleteNote(slug, id, page);
    return ok ? new Response(null, { status: 204 }) : noteNotFound();
  } catch (error) {
    return failed("save", error);
  }
};

export const ALL = methodNotAllowed(["DELETE", "GET", "PATCH", "POST"], GET);

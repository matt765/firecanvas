import type { APIRoute } from "astro";

import { methodNotAllowed, serverError, unreadableBody } from "@/utils/http";
import { VARIANT_NAME_MAX, VARIANT_NAME_MIN } from "@/utils/names";
import { copyNotes, dropNotes, moveNotes } from "@/utils/notes";
import {
  ConflictError,
  deleteVariant,
  duplicateVariant,
  isValidSlug,
  isValidVariantFile,
  renameVariant,
  resolvePage,
} from "@/utils/projects";

/**
 * The variant is named in the query rather than in the path: Astro treats a
 * trailing `.html` as an alias of the extensionless route, so a file name in
 * the path would arrive here stripped. `page` names the page it is on, and
 * leaving it out means the project folder itself.
 */
const target = async (
  params: Record<string, string | undefined>,
  url: URL,
): Promise<{ slug: string; file: string; page: string } | Response> => {
  const slug = params.slug;
  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }
  if (!isValidSlug(slug)) {
    return new Response("Invalid slug", { status: 400 });
  }
  const file = url.searchParams.get("file") ?? "";
  if (!file) {
    return new Response("Missing file", { status: 400 });
  }
  if (!isValidVariantFile(file)) {
    return new Response("Invalid file", { status: 400 });
  }
  const page = await resolvePage(slug, url.searchParams.get("page"));
  if (page === null) {
    return new Response("Page not found", { status: 404 });
  }
  return { slug, file, page };
};

const notFound = () => new Response("Variant not found", { status: 404 });

/** A refusal answers with 409; anything else is a failure, logged under `action`. */
const conflict = (error: unknown, action: string): Response => {
  if (error instanceof ConflictError) {
    return new Response(error.message, { status: 409 });
  }
  return serverError(`Could not ${action} the variant:`, error);
};

export const DELETE: APIRoute = async ({ params, url }) => {
  try {
    const found = await target(params, url);
    if (found instanceof Response) return found;

    /** The file is gone already; notes that fail to go with it must not undo that. */
    const ok = await deleteVariant(found.slug, found.file, found.page, () =>
      dropNotes(found.slug, found.file, found.page).catch((error: unknown) => {
        console.error(
          "Could not remove the notes of the deleted variant:",
          error,
        );
      }),
    );
    if (!ok) return notFound();
    return new Response(null, { status: 204 });
  } catch (error) {
    return conflict(error, "delete");
  }
};

/** Renames the variant's file, which is what the canvas labels it by. */
export const PATCH: APIRoute = async ({ params, request, url }) => {
  const found = await target(params, url);
  if (found instanceof Response) return found;

  const body: unknown = await request.json().catch(unreadableBody);
  const field = (body as { name?: unknown } | null)?.name;
  const name = typeof field === "string" ? field.trim() : "";
  if (name.length < VARIANT_NAME_MIN) {
    return new Response("Variant name must not be empty", { status: 400 });
  }
  if (name.length > VARIANT_NAME_MAX) {
    return new Response(
      `Variant name must be at most ${VARIANT_NAME_MAX} characters`,
      { status: 400 },
    );
  }

  try {
    /** The rename has happened; notes that fail to follow must not undo it. */
    const file = await renameVariant(
      found.slug,
      found.file,
      name,
      found.page,
      (next) =>
        moveNotes(found.slug, found.file, next, found.page).catch(
          (error: unknown) => {
            console.error(
              "Could not move the notes to the renamed variant:",
              error,
            );
          },
        ),
    );
    if (file === null) return notFound();
    return Response.json({ file });
  } catch (error) {
    return conflict(error, "rename");
  }
};

/** Copies the variant, and its notes, to a new file beside it. */
export const POST: APIRoute = async ({ params, url }) => {
  const found = await target(params, url);
  if (found instanceof Response) return found;

  try {
    /** The copy exists already; notes that fail to follow must not undo it. */
    const file = await duplicateVariant(
      found.slug,
      found.file,
      found.page,
      (next) =>
        copyNotes(found.slug, found.file, next, found.page).catch(
          (error: unknown) => {
            console.error("Could not copy the notes to the duplicate:", error);
          },
        ),
    );
    if (file === null) return notFound();
    return Response.json({ file }, { status: 201 });
  } catch (error) {
    return conflict(error, "duplicate");
  }
};

export const ALL = methodNotAllowed(["DELETE", "PATCH", "POST"]);

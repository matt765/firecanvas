import type { APIRoute } from "astro";

import {
  previewMessage,
  previewResponse,
  previewView,
  renderPreview,
} from "@/utils/design-preview/render";
import { methodNotAllowed } from "@/utils/http";
import {
  PROJECT_DESIGN_FILE,
  readProjectDesignText,
} from "@/utils/project-design";
import { isValidSlug } from "@/utils/projects";

/**
 * The project's own DESIGN.md drawn the same way a catalog style is. The file
 * was written by a person or an agent, so it is only ever read: every value is
 * checked before it reaches the page, and the page runs no script.
 */
export const GET: APIRoute = async ({ params, url }) => {
  const slug = params.slug ?? "";
  if (!isValidSlug(slug)) {
    return previewMessage("This project does not exist.", 400);
  }

  try {
    const text = await readProjectDesignText(slug);
    if (text === null) {
      return previewMessage(
        "This project has no DESIGN.md the preview can read. A file over 1 MB is not read.",
        404,
      );
    }
    return previewResponse(
      renderPreview(
        text,
        PROJECT_DESIGN_FILE,
        previewView(url.searchParams.get("view")),
      ),
    );
  } catch (error) {
    console.error(`Could not draw the DESIGN.md of "${slug}"`, error);
    return previewMessage("The preview could not be drawn.", 500);
  }
};

export const ALL = methodNotAllowed(["GET"], GET);

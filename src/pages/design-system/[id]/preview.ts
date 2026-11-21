import type { APIRoute } from "astro";

import {
  previewMessage,
  previewResponse,
  previewView,
  renderPreview,
} from "@/utils/design-preview/render";
import {
  catalogDesignFile,
  designSystemExists,
  readDesignFile,
} from "@/utils/design-systems";
import { methodNotAllowed } from "@/utils/http";

/**
 * A catalog style drawn as a page for the picker's frame, built from its
 * DESIGN.md on each request. The id pattern allows no separator and no dot,
 * so it cannot name a file outside the catalog folder.
 */
export const GET: APIRoute = async ({ params, url }) => {
  const id = params.id ?? "";
  if (!(await designSystemExists(id))) {
    return previewMessage("This design system is not in the catalog.", 404);
  }
  const file = catalogDesignFile(id);

  try {
    const text = file ? await readDesignFile(file) : null;
    if (text === null) {
      return previewMessage("This DESIGN.md could not be read.", 404);
    }
    return previewResponse(
      renderPreview(text, id, previewView(url.searchParams.get("view"))),
    );
  } catch (error) {
    console.error(`Could not draw the preview for "${id}"`, error);
    return previewMessage("The preview could not be drawn.", 500);
  }
};

export const ALL = methodNotAllowed(["GET"], GET);

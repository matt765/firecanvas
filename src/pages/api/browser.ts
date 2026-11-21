import type { APIRoute } from "astro";

import { findBrowserAgain } from "@/utils/browser-shot";
import { methodNotAllowed, serverError } from "@/utils/http";

/** Looks for an installed Chromium-based browser again and says whether one is there. */
export const POST: APIRoute = () => {
  try {
    return Response.json({ found: findBrowserAgain() !== null });
  } catch (error) {
    return serverError("Could not look for a browser:", error);
  }
};

export const ALL = methodNotAllowed(["POST"]);

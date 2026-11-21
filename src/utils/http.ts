import type { APIRoute } from "astro";

/**
 * Astro sends a method with no handler of its own to `ALL` before it falls
 * back from HEAD to GET, so HEAD is handed to GET here.
 */
export const methodNotAllowed = (
  allowed: string[],
  get?: APIRoute,
): APIRoute => {
  const methods = get ? [...allowed, "HEAD"] : allowed;
  return (context) => {
    if (get && context.request.method === "HEAD") return get(context);
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: methods.join(", ") },
    });
  };
};

/**
 * A GET carries no `Origin` from the page itself, so the fetch metadata tells
 * another site's `<img>` apart: it would start the browser run here on every
 * load. `same-site` is refused too, as another app on a different localhost
 * port counts as the same site. No header at all (older clients, scripts) is
 * let through.
 */
export const fromThisApp = (request: Request | undefined): boolean => {
  const site = request?.headers?.get("Sec-Fetch-Site") ?? null;
  return site === null || site === "same-origin" || site === "none";
};

export const SERVER_ERROR_MESSAGE = "Something went wrong";

export const unreadableBody = (error: unknown): null => {
  console.error("Could not read the request body:", error);
  return null;
};

export const serverError = (label: string, error: unknown): Response => {
  console.error(label, error);
  return new Response(SERVER_ERROR_MESSAGE, { status: 500 });
};

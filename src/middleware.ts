import { defineMiddleware } from "astro:middleware";

import { applySecurityHeaders, isRefusedRequest } from "@/utils/request-guard";

const forbidden = () =>
  new Response("Forbidden", {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });

export const onRequest = defineMiddleware(async (context, next) => {
  const { request } = context;
  if (isRefusedRequest(request)) return forbidden();

  const response = await next();
  applySecurityHeaders(
    response.headers,
    context.url.pathname,
    request.headers.get("Sec-Fetch-Dest"),
  );
  return response;
});

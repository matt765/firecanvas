import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("astro:middleware", () => ({
  defineMiddleware: (handler: unknown) => handler,
}));

type Handler = (
  context: { request: Request; url: URL },
  next: () => Promise<Response>,
) => Promise<Response>;

let onRequest!: Handler;

const run = (pathname: string, headers: Record<string, string> = {}) => {
  const url = new URL(`http://localhost${pathname}`);
  const request = new Request(url, {
    headers: { host: "localhost", ...headers },
  });
  return onRequest({ request, url }, async () => new Response("ok"));
};

beforeAll(async () => {
  const mod = await import("@/middleware");
  onRequest = mod.onRequest as unknown as Handler;
});

describe("the guard in front of the app", () => {
  it("answers 403 and never reaches the app for a foreign Host", async () => {
    const url = new URL("http://localhost/");
    const request = new Request(url, { headers: { host: "evil.test" } });
    const next = vi.fn(async () => new Response("ok"));

    const response = await onRequest({ request, url }, next);

    expect(response.status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("headers on a variant", () => {
  it("allows only this app to frame a variant", async () => {
    const response = await run("/variant/demo/a.html", {
      "Sec-Fetch-Dest": "iframe",
    });
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'self'",
    );
  });

  it("keeps the header when the browser sends no fetch metadata", async () => {
    const response = await run("/variant/demo/a.html");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'self'",
    );
  });

  it("joins the sandbox and the framing rule on a direct visit", async () => {
    const response = await run("/variant/demo/a.html", {
      "Sec-Fetch-Dest": "document",
    });
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "sandbox allow-scripts; frame-ancestors 'self'",
    );
  });

  it("carries the headers the rest of the app has", async () => {
    const response = await run("/variant/demo/a.html");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(response.headers.get("Permissions-Policy")).toContain("camera=()");
  });
});

describe("headers on a design system preview", () => {
  it("carries the shared headers, runs no script and is framed only by this app", async () => {
    const response = await run("/design-system/demo/preview");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(response.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(response.headers.get("X-Frame-Options")).toBeNull();
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "sandbox; default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; frame-ancestors 'self'",
    );
  });
});

describe("headers on the rest of the app", () => {
  it("keeps the framing and content type rules", async () => {
    const response = await run("/");
    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'self'",
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

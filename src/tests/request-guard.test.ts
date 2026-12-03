import { describe, expect, it } from "vitest";

import {
  applySecurityHeaders,
  isForeignOrigin,
  isLocalHost,
  isRefusedRequest,
} from "@/utils/request-guard";

const requestWith = (
  method: string,
  headers: Record<string, string>,
): Request => new Request("http://localhost/api/projects", { method, headers });

const headersFor = (pathname: string, fetchDest: string | null = null) => {
  const headers = new Headers();
  applySecurityHeaders(headers, pathname, fetchDest);
  return headers;
};

describe("isLocalHost", () => {
  it.each([
    "localhost",
    "localhost:4321",
    "LOCALHOST:4321",
    "127.0.0.1",
    "127.0.0.1:4321",
    "[::1]",
    "[::1]:4321",
  ])("accepts %s", (host) => {
    expect(isLocalHost(host)).toBe(true);
  });

  it.each([
    "example.com",
    "localhost.example.com",
    "127.0.0.1.example.com",
    "192.168.0.10:4321",
    "0.0.0.0:4321",
    "user@example.com",
    "",
    "[bad",
  ])("refuses %s", (host) => {
    expect(isLocalHost(host)).toBe(false);
  });
});

describe("isForeignOrigin", () => {
  it("accepts a page served under the host of the request", () => {
    expect(isForeignOrigin("http://localhost:4321", "localhost:4321")).toBe(
      false,
    );
    expect(isForeignOrigin("http://LOCALHOST:4321", "localhost:4321")).toBe(
      false,
    );
  });

  it.each([
    ["another port", "http://localhost:9999"],
    ["another site", "https://example.com"],
    ["another loopback name", "http://127.0.0.1:4321"],
    ["an origin that does not parse", "not an origin"],
    ["an opaque origin", "file://"],
  ])("refuses %s", (_label, origin) => {
    expect(isForeignOrigin(origin, "localhost:4321")).toBe(true);
  });

  it("refuses a foreign name that matches the host of the request", () => {
    expect(isForeignOrigin("http://evil.test", "evil.test")).toBe(true);
  });
});

describe("isRefusedRequest", () => {
  it("refuses a request with no Host or a foreign one", () => {
    expect(isRefusedRequest(requestWith("GET", { origin: "x" }))).toBe(true);
    expect(isRefusedRequest(requestWith("GET", { host: "evil.test" }))).toBe(
      true,
    );
  });

  it("lets a change through with no Origin, as a script would send it", () => {
    expect(
      isRefusedRequest(requestWith("POST", { host: "localhost:4321" })),
    ).toBe(false);
  });

  it("refuses a change from another origin and keeps the same origin", () => {
    const host = "localhost:4321";
    expect(
      isRefusedRequest(
        requestWith("POST", { host, origin: "https://example.com" }),
      ),
    ).toBe(true);
    expect(
      isRefusedRequest(
        requestWith("DELETE", { host, origin: "http://localhost:4321" }),
      ),
    ).toBe(false);
  });

  it.each(["GET", "HEAD"])("does not read the Origin of %s", (method) => {
    expect(
      isRefusedRequest(
        requestWith(method, {
          host: "localhost:4321",
          origin: "https://example.com",
        }),
      ),
    ).toBe(false);
  });
});

describe("applySecurityHeaders", () => {
  it("guards a page of the app against framing by another site", () => {
    const headers = headersFor("/projects/demo");

    expect(headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'self'",
    );
    expect(headers.get("Vary")).toBeNull();
  });

  it("sandboxes a variant opened directly and only then", () => {
    expect(
      headersFor("/variant/demo/a.html", "document").get(
        "Content-Security-Policy",
      ),
    ).toBe("sandbox allow-scripts; frame-ancestors 'self'");
    expect(
      headersFor("/variant/demo/a.html", "iframe").get(
        "Content-Security-Policy",
      ),
    ).toBe("frame-ancestors 'self'");
  });

  it("varies a variant by how it was fetched and leaves it frameable", () => {
    const headers = headersFor("/variant/demo/a.html");

    expect(headers.get("Vary")).toBe("Sec-Fetch-Dest");
    expect(headers.get("X-Frame-Options")).toBeNull();
  });

  it("keeps an earlier Vary value on a variant", () => {
    const headers = new Headers({ Vary: "Accept-Encoding" });
    applySecurityHeaders(headers, "/variant/demo/a.html", null);

    expect(headers.get("Vary")).toBe("Accept-Encoding, Sec-Fetch-Dest");
  });

  it.each(["/", "/variant/demo/a.html", "/design-system/demo/preview"])(
    "sends the shared headers on %s",
    (pathname) => {
      const headers = headersFor(pathname);

      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Referrer-Policy")).toBe("same-origin");
      expect(headers.get("Permissions-Policy")).toContain("camera=()");
      expect(headers.get("Permissions-Policy")).toContain("bluetooth=()");
    },
  );

  it("does not treat a look-alike route as a framed one", () => {
    expect(headersFor("/variants").get("X-Frame-Options")).toBe("SAMEORIGIN");
  });

  it("guards the app against framing on a document request", () => {
    const headers = headersFor("/", "document");
    expect(headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'self'",
    );
    expect(headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
  });
});

const PREVIEW_POLICY =
  "sandbox; default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; frame-ancestors 'self'";

describe("applySecurityHeaders on /design-system/*", () => {
  it.each([
    ["/design-system/demo/preview", "document"],
    ["/design-system/demo/preview", "iframe"],
    ["/design-system/demo/preview", null],
    ["/design-system/project/demo/preview", "iframe"],
    ["/design-system/no-such-address", "document"],
  ])(
    "runs no script on %s for %s and reaches only Google Fonts",
    (pathname, dest) => {
      expect(headersFor(pathname, dest).get("Content-Security-Policy")).toBe(
        PREVIEW_POLICY,
      );
    },
  );
});

import path from "node:path";

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

const shot = vi.hoisted(() => ({
  browser: "/fake/chrome" as string | null,
  bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) as Uint8Array | null,
  calls: [] as Array<{
    url: string;
    width: number;
    height: number;
    options: unknown;
  }>,
}));

/** No real browser is ever started: the route only sees these answers. */
vi.mock("@/utils/browser-shot", () => ({
  findBrowser: () => shot.browser,
  serverShotsEnabled: () => false,
  shoot: async (
    url: string,
    width: number,
    height: number,
    options: unknown,
  ) => {
    shot.calls.push({ url, width, height, options });
    return shot.bytes;
  },
}));

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let exportPng!: Route;

const ORIGIN = "http://localhost:4321";

const png = (
  slug: string,
  query: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> => {
  const url = new URL(`${ORIGIN}/api/export/${slug}/png`);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return exportPng({
    params: { slug },
    request: new Request(url, { headers }),
    url,
  });
};

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  exportPng = (await import("@/pages/api/export/[slug]/png"))
    .GET as unknown as Route;

  const project = makeProject(dir, "demo", projectMeta("demo"));
  writeVariant(project, "hero.html", { body: "<h1>zażółć</h1>" });

  const shop = makeProject(dir, "shop", pagedMeta("shop", true));
  writeVariant(shop, "home.html", { body: "<main>home</main>" });
  writeVariant(path.join(shop, "pricing"), "cards.html", {
    body: "<main>cards</main>",
  });
  writeVariant(path.join(shop, "assets"), "helper.html");

  const off = makeProject(dir, "shop-off", pagedMeta("shop-off", false));
  writeVariant(path.join(off, "pricing"), "cards.html");
});

const pagedMeta = (slug: string, enabled: boolean) => {
  return projectMeta(slug, {
    pages: {
      enabled,
      rootName: "Home",
      list: [{ dir: "pricing", name: "Pricing" }],
    },
  });
};

const HIDDEN_PAGES = [
  ["shop", "assets"],
  ["shop", "ghost"],
  ["shop", "../demo"],
] as const;

afterEach(() => {
  shot.browser = "/fake/chrome";
  shot.bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  shot.calls.length = 0;
});

afterAll(() => cleanup());

describe("GET /api/export/[slug]/png", () => {
  const valid = { file: "hero.html", width: "1440", height: "3200" };

  it("renders the whole page at full size and hands it over", async () => {
    const response = await png("demo", { ...valid, vh: "900" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="hero.png"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    expect(shot.calls).toHaveLength(1);
    const [call] = shot.calls;
    expect(call.width).toBe(1440);
    expect(call.height).toBe(3200);
    expect(call.url).toBe(`${ORIGIN}/variant/demo/hero.html?vw=1440&vh=900`);
    expect(call.options).toEqual({
      scale: 1,
      timeoutMs: 30000,
      queue: "export",
      signal: expect.any(AbortSignal),
    });
  });

  it("refuses a request from another site, and lets this app and plain clients through", async () => {
    for (const site of ["cross-site", "same-site"]) {
      const response = await png("demo", valid, { "Sec-Fetch-Site": site });
      expect(response.status, `expected 403 for ${site}`).toBe(403);
    }
    expect(shot.calls).toHaveLength(0);

    for (const site of ["same-origin", "none"]) {
      const response = await png("demo", valid, { "Sec-Fetch-Site": site });
      expect(response.status, `expected 200 for ${site}`).toBe(200);
    }
    expect((await png("demo", valid)).status).toBe(200);
  });

  it("reads viewport units against the reference screen when none is given", async () => {
    await png("demo", valid);
    expect(shot.calls[0].url).toContain("&vh=900");
  });

  it("rejects a malformed slug, file, width or height", async () => {
    expect((await png("../escape", valid)).status).toBe(400);
    expect((await png("demo", { ...valid, file: "../x.html" })).status).toBe(
      400,
    );
    expect(
      (await png("demo", { ...valid, file: "_project.json" })).status,
    ).toBe(400);
    expect((await png("demo", { ...valid, width: "wide" })).status).toBe(400);
    expect((await png("demo", { ...valid, height: "-5" })).status).toBe(400);
    expect((await png("demo", { ...valid, height: "12.5" })).status).toBe(400);
    expect((await png("demo", { ...valid, vh: "0" })).status).toBe(400);
    expect(shot.calls).toHaveLength(0);
  });

  it("asks for a measurement when the page has none", async () => {
    const response = await png("demo", { file: "hero.html", width: "1440" });
    expect(response.status).toBe(409);
  });

  it("refuses a page taller than one picture can be", async () => {
    expect((await png("demo", { ...valid, height: "16384" })).status).toBe(200);
    const response = await png("demo", { ...valid, height: "16385" });
    expect(response.status).toBe(413);
    expect(shot.calls).toHaveLength(1);
  });

  it("reports a variant that is not there", async () => {
    expect((await png("demo", { ...valid, file: "gone.html" })).status).toBe(
      404,
    );
    expect((await png("nobody", valid)).status).toBe(404);
  });

  it("says so when there is no browser to render with", async () => {
    shot.browser = null;
    const response = await png("demo", valid);
    expect(response.status).toBe(501);
    expect(shot.calls).toHaveLength(0);
  });

  it("reports a render that failed", async () => {
    shot.bytes = null;
    expect((await png("demo", valid)).status).toBe(500);
  });

  it("renders a variant of another page from its folder", async () => {
    const response = await png("shop", {
      ...valid,
      file: "cards.html",
      page: "pricing",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="pricing-cards.png"',
    );
    expect(shot.calls[0].url).toBe(
      `${ORIGIN}/variant/shop/pricing/cards.html?vw=1440&vh=900`,
    );
  });

  it("treats an empty page as the root one", async () => {
    const response = await png("shop", {
      ...valid,
      file: "home.html",
      page: "",
    });
    expect(response.status).toBe(200);
    expect(shot.calls[0].url).toBe(
      `${ORIGIN}/variant/shop/home.html?vw=1440&vh=900`,
    );
  });

  it("looks for the file on the page it was asked for", async () => {
    expect(
      (await png("shop", { ...valid, file: "home.html", page: "pricing" }))
        .status,
    ).toBe(404);
    expect((await png("shop", { ...valid, file: "cards.html" })).status).toBe(
      404,
    );
  });

  it("answers 404 for a page that is not registered", async () => {
    for (const [slug, page] of HIDDEN_PAGES) {
      const response = await png(slug, { ...valid, file: "cards.html", page });
      expect(response.status, `${slug} ${page}`).toBe(404);
      expect(await response.text()).toBe("Page not found");
    }
    expect(shot.calls).toHaveLength(0);
  });
});

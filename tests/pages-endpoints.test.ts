import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let exportCanvas!: Route;
let exportZip!: Route;
let order!: Route;
let width!: Route;
let notes!: Record<"GET" | "POST", Route>;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  exportCanvas = (await import("@/pages/api/export/[slug]/canvas"))
    .POST as unknown as Route;
  exportZip = (await import("@/pages/api/export/[slug]/zip"))
    .GET as unknown as Route;
  order = (await import("@/pages/api/projects/[slug]/order"))
    .PUT as unknown as Route;
  width = (await import("@/pages/api/projects/[slug]/width"))
    .PUT as unknown as Route;
  notes =
    (await import("@/pages/api/projects/[slug]/notes")) as unknown as typeof notes;

  const shop = makeProject(dir, "shop", pagedMeta("shop", true));
  writeVariant(shop, "home.html", { body: "<main>home</main>" });
  writeVariant(path.join(shop, "pricing"), "cards.html", {
    body: "<main>cards</main>",
  });
  writeVariant(path.join(shop, "pricing"), "table.html");
  writeVariant(path.join(shop, "assets"), "helper.html");

  const off = makeProject(dir, "shop-off", pagedMeta("shop-off", false));
  writeVariant(off, "home.html");
  writeVariant(path.join(off, "pricing"), "cards.html");
});

afterAll(() => cleanup());

const pagedMeta = (slug: string, enabled: boolean) => {
  return projectMeta(slug, {
    pages: {
      enabled,
      rootName: "Home",
      list: [{ dir: "pricing", name: "Pricing" }],
    },
  });
};

const call = (
  route: Route,
  slug: string,
  options: { method?: string; query?: Record<string, string>; body?: unknown },
) => {
  const url = new URL(`http://localhost/api/${slug}`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }
  const request = new Request(url, {
    method: options.method ?? "POST",
    headers: { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return route({ params: { slug }, request, url });
};

/** The entry names of an archive, read from its central directory. */
const zipNames = (zip: Buffer): string[] => {
  const names: string[] = [];
  let at = zip.readUInt32LE(zip.length - 22 + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const length = zip.readUInt16LE(at + 28);
    names.push(zip.toString("utf8", at + 46, at + 46 + length));
    at += 46 + length;
  }
  return names;
};

describe("POST /api/export/[slug]/canvas with a page", () => {
  it("exports the page's variants under a name that says which page", async () => {
    const response = await call(exportCanvas, "shop", {
      query: { page: "pricing" },
      body: {},
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="shop-pricing-canvas.html"',
    );
    const html = await response.text();
    /** The variants travel as JSON with `<` escaped, so the tags are matched without it. */
    expect(html).toContain("main>cards");
    expect(html).not.toContain("main>home");
  });

  it("still exports the root page without one", async () => {
    const response = await call(exportCanvas, "shop", { body: {} });
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="shop-canvas.html"',
    );
    const html = await response.text();
    expect(html).toContain("main>home");
    expect(html).not.toContain("main>cards");
  });

  it("answers 404 for a page that is not registered", async () => {
    for (const [slug, page] of [
      ["shop", "assets"],
      ["shop", "ghost"],
    ]) {
      const response = await call(exportCanvas, slug, {
        query: { page },
        body: {},
      });
      expect(response.status, `${slug} ${page}`).toBe(404);
    }
  });

  it("exports a page an older _meta.json turned off", async () => {
    const response = await call(exportCanvas, "shop-off", {
      query: { page: "pricing" },
      body: {},
    });
    expect(response.status).toBe(200);
  });
});

describe("GET /api/export/[slug]/zip with pages", () => {
  it("puts the root page at the top and each page in its folder", async () => {
    const response = await call(exportZip, "shop", { method: "GET" });
    expect(response.status).toBe(200);
    const names = zipNames(Buffer.from(await response.arrayBuffer()));
    expect(names.sort()).toEqual([
      "home.html",
      "pricing/cards.html",
      "pricing/table.html",
    ]);
  });

  it("leaves out the pages hidden by pages being off", async () => {
    const response = await call(exportZip, "shop-off", { method: "GET" });
    const names = zipNames(Buffer.from(await response.arrayBuffer()));
    expect(names).toEqual(["home.html"]);
  });
});

describe("order and width of a page", () => {
  it("saves both in the page folder", async () => {
    const saved = await call(order, "shop", {
      method: "PUT",
      body: { order: ["table.html", "cards.html"], page: "pricing" },
    });
    expect(saved.status).toBe(200);
    const pricing = path.join(dir, "shop", "pricing");
    expect(
      JSON.parse(readFileSync(path.join(pricing, "_order.json"), "utf8")),
    ).toEqual(["table.html", "cards.html"]);

    const sized = await call(width, "shop", {
      method: "PUT",
      body: { file: "cards.html", width: 393, page: "pricing" },
    });
    expect(sized.status).toBe(200);
    expect(existsSync(path.join(pricing, "_widths.json"))).toBe(true);
    expect(existsSync(path.join(dir, "shop", "_widths.json"))).toBe(false);
  });

  it("refuses a page that is not registered, or not a string", async () => {
    const unknown = await call(order, "shop", {
      method: "PUT",
      body: { order: [], page: "ghost" },
    });
    expect(unknown.status).toBe(404);
    const wrong = await call(width, "shop", {
      method: "PUT",
      body: { file: "cards.html", width: 393, page: 7 },
    });
    expect(wrong.status).toBe(400);
  });
});

describe("notes of a page", () => {
  it("are kept in the page folder", async () => {
    const created = await call(notes.POST, "shop", {
      query: { page: "pricing" },
      body: { file: "cards.html", x: 1, y: 2, width: 1440, text: "Tighter" },
    });
    expect(created.status).toBe(201);
    expect(existsSync(path.join(dir, "shop", "pricing", "_notes.json"))).toBe(
      true,
    );
    expect(existsSync(path.join(dir, "shop", "_notes.json"))).toBe(false);

    const listed = await call(notes.GET, "shop", {
      method: "GET",
      query: { page: "pricing" },
    });
    expect((await listed.json()).notes).toHaveLength(1);
    const root = await call(notes.GET, "shop", { method: "GET" });
    expect((await root.json()).notes).toEqual([]);
  });

  it("need the variant on that page, and a page that is registered", async () => {
    const missing = await call(notes.POST, "shop", {
      query: { page: "pricing" },
      body: { file: "home.html", x: 1, y: 2, width: 1440, text: "Nope" },
    });
    expect(missing.status).toBe(404);
    const unknown = await call(notes.GET, "shop", {
      method: "GET",
      query: { page: "ghost" },
    });
    expect(unknown.status).toBe(404);
  });
});

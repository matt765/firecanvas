import { mkdirSync, writeFileSync } from "node:fs";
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
  request?: Request;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let GET!: Route;

const get = async (
  slug: string,
  file: string,
  headers?: Record<string, string>,
): Promise<Response> => {
  const request = headers
    ? new Request("http://localhost/variant", { headers })
    : undefined;
  return GET({ params: { slug, file }, request });
};

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());

  const project = makeProject(dir, "served", projectMeta("served"));
  writeVariant(project, "page.html", { body: "<main>served</main>" });
  writeVariant(project, path.join("frames", "iphone.html"));
  for (const name of [
    "sketch.jsx",
    "site.css",
    "app.js",
    "photo.png",
    "font.woff2",
    "data.json",
  ]) {
    writeFileSync(path.join(project, name), "beside the variant", "utf8");
  }
  mkdirSync(path.join(project, "folder"), { recursive: true });

  const secret = path.join(dir, "outside.txt");
  writeFileSync(secret, "do not serve me", "utf8");

  const mod = await import("@/pages/variant/[slug]/[...file]");
  GET = mod.GET as unknown as Route;
});

afterAll(() => cleanup());

describe("serving a variant", () => {
  it("returns the file with an html content type", async () => {
    const response = await get("served", "page.html");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    await expect(response.text()).resolves.toContain("<main>served</main>");
  });

  /**
   * Astro resolves `/x.html` to `/x`, so the extension has to be recovered
   * here. This is the shape the router actually delivers.
   */
  it("finds a variant when the .html extension was stripped en route", async () => {
    const response = await get("served", "page");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    await expect(response.text()).resolves.toContain("<main>served</main>");
  });

  it("does not invent an extension for a name that has one", async () => {
    expect((await get("served", "page.htm")).status).toBe(404);
  });

  it("revalidates with an ETag instead of resending the body", async () => {
    const first = await get("served", "page.html");
    const etag = first.headers.get("ETag");
    expect(etag).toBeTruthy();
    expect(first.headers.get("Cache-Control")).toBe("no-cache");

    const second = await get("served", "page.html", {
      "If-None-Match": etag as string,
    });
    expect(second.status).toBe(304);
    await expect(second.text()).resolves.toBe("");

    const stale = await get("served", "page.html", {
      "If-None-Match": 'W/"stale"',
    });
    expect(stale.status).toBe(200);
  });

  it("serves helper files from a subfolder", async () => {
    const response = await get("served", "frames/iphone.html");
    expect(response.status).toBe(200);
  });

  it("does not serve a file beside the variant that is not HTML", async () => {
    for (const file of [
      "sketch.jsx",
      "site.css",
      "app.js",
      "photo.png",
      "font.woff2",
      "data.json",
    ]) {
      const response = await get("served", file);
      expect(response.status, `expected 404 for ${file}`).toBe(404);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  });
});

describe("refusing everything else", () => {
  it("refuses paths that climb out of the project", async () => {
    for (const file of [
      "../outside.txt",
      "../../outside.txt",
      "frames/../../outside.txt",
      "..%2Foutside.txt",
    ]) {
      const response = await get("served", file);
      expect(response.status, `expected 404 for ${file}`).toBe(404);
    }
  });

  it("refuses metadata, including through a normalised path", async () => {
    expect((await get("served", "_project.json")).status).toBe(404);
    expect((await get("served", "frames/../_project.json")).status).toBe(404);
  });

  it("refuses an unsafe or unknown project slug", async () => {
    expect((await get("..", "page.html")).status).toBe(404);
    expect((await get("Served", "page.html")).status).toBe(404);
    expect((await get("ghost", "page.html")).status).toBe(404);
  });

  it("refuses directories and missing files", async () => {
    expect((await get("served", "folder")).status).toBe(404);
    expect((await get("served", "nope.html")).status).toBe(404);
  });

  it("refuses a request with no file at all", async () => {
    const response = await GET({ params: { slug: "served", file: undefined } });
    expect(response.status).toBe(404);
  });
});

describe("reading sizes against the frame instead of a window", () => {
  let project!: string;

  const at = (file: string, query = ""): Promise<Response> =>
    GET({
      params: { slug: "sized", file },
      request: new Request(`http://localhost/variant/sized/${file}${query}`),
    });

  beforeAll(() => {
    project = makeProject(dir, "sized", projectMeta("sized"));
    writeVariant(project, "hero.html", {
      body: '<main style="min-height:100vh;width:50vw">hero</main>',
    });
  });

  it("turns window-relative sizes into pixels when a size is given", async () => {
    const html = await (await at("hero.html", "?vw=1440&vh=810")).text();

    expect(html).toContain("min-height:810px");
    expect(html).toContain("width:720px");
    expect(html).not.toContain("vh");
  });

  it("leaves the file untouched when no size is given", async () => {
    const html = await (await at("hero.html")).text();

    expect(html).toContain("min-height:100vh");
    expect(html).toContain("width:50vw");
  });

  it("needs both sizes, and sensible ones", async () => {
    for (const query of [
      "?vw=1440",
      "?vh=810",
      "?vw=0&vh=810",
      "?vw=-5&vh=810",
      "?vw=abc&vh=810",
      "?vw=999999&vh=810",
    ]) {
      const html = await (await at("hero.html", query)).text();
      expect(html, `expected ${query} to be ignored`).toContain("100vh");
    }
  });

  it("hands a sized copy its own validator, so the two never mix", async () => {
    const plain = (await at("hero.html")).headers.get("ETag");
    const sized = (await at("hero.html", "?vw=1440&vh=810")).headers.get(
      "ETag",
    );
    const other = (await at("hero.html", "?vw=393&vh=221")).headers.get("ETag");

    expect(sized).not.toBe(plain);
    expect(sized).not.toBe(other);
  });

  it("hands the file over as written when it is being downloaded", async () => {
    const html = await (
      await at("hero.html", "?vw=1440&vh=810&download=1")
    ).text();

    expect(html).toContain("100vh");
  });

  it("names a download with a plain name and the real one beside it", async () => {
    writeVariant(project, "żółw plan.html");
    const response = await at("żółw plan.html", "?download=1");

    expect(response.headers.get("Content-Disposition")).toBe(
      `attachment; filename="_w_plan.html"; filename*=UTF-8''${encodeURIComponent("żółw plan.html")}`,
    );
  });
});

describe("what stays out of reach", () => {
  const guarded = (slug: string) => {
    const project = makeProject(dir, slug, projectMeta(slug));
    writeVariant(project, "a.html");
    return project;
  };

  it("does not serve a hidden file", async () => {
    const project = guarded("hidden");
    writeFileSync(path.join(project, ".env"), "SECRET=1", "utf8");

    expect((await get("hidden", ".env")).status).toBe(404);
  });

  it("does not leave the project for a folder with a longer name", async () => {
    guarded("near");
    writeVariant(makeProject(dir, "near-by"), "secret.html");

    expect((await get("near", "../near-by/secret.html")).status).toBe(404);
  });

  it("does not take a backslash for a way out", async () => {
    guarded("slashed");
    writeVariant(makeProject(dir, "slashed-out"), "secret.html");

    expect((await get("slashed", "..\\slashed-out\\secret.html")).status).toBe(
      404,
    );
  });
});

describe("serving a page's variant", () => {
  it("serves a variant from a page folder and refuses its metadata", async () => {
    const project = makeProject(dir, "paged-serve", projectMeta("paged-serve"));
    writeVariant(path.join(project, "pricing"), "x.html", {
      body: "<main>page</main>",
    });
    writeFileSync(path.join(project, "pricing", "_order.json"), "[]", "utf8");

    const served = await get("paged-serve", "pricing/x.html");
    expect(served.status).toBe(200);
    await expect(served.text()).resolves.toContain("<main>page</main>");
    expect((await get("paged-serve", "pricing/_order.json")).status).toBe(404);
  });
});

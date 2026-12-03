import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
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
  url?: URL;
}) => Promise<Response>;

const WINDOWS = process.platform === "win32";

let dir!: string;
let project!: string;
let cleanup!: () => Promise<void>;
let projects!: typeof import("@/utils/project-meta");
let variantRoute!: Route;
let zipRoute!: Route;
let canvasRoute!: Route;

const serve = (slug: string, file: string): Promise<Response> =>
  variantRoute({
    params: { slug, file },
    request: new Request(`http://localhost/variant/${slug}/${file}`),
  });

const zip = (slug: string, headers?: Record<string, string>) =>
  zipRoute({
    params: { slug },
    request: new Request(`http://localhost/api/export/${slug}/zip`, {
      headers,
    }),
  });

const exportCanvas = (slug: string, page: string): Promise<Response> => {
  const url = new URL(
    `http://localhost/api/export/${slug}/canvas?page=${page}`,
  );
  return canvasRoute({
    params: { slug },
    request: new Request(url, { method: "POST" }),
    url,
  });
};

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  projects = await import("@/utils/project-meta");

  const outside = path.join(dir, "..", `${path.basename(dir)}-outside`);
  mkdirSync(outside, { recursive: true });
  writeFileSync(path.join(outside, "secret.css"), "outside-secret-css", "utf8");
  writeVariant(outside, "secret.html", { body: "outside-secret-html" });

  project = makeProject(
    dir,
    "linked",
    projectMeta("linked", {
      pages: {
        enabled: true,
        rootName: "Home",
        list: [
          { dir: "ext", name: "Ext" },
          { dir: "alias", name: "Alias" },
        ],
      },
    }),
  );
  writeVariant(project, "home.html", { body: "project-home" });
  writeFileSync(path.join(project, "style.css"), "project-css", "utf8");
  writeVariant(path.join(project, "real"), "inner.html", {
    body: "project-inner",
  });
  writeFileSync(path.join(project, "_private.txt"), "metadata", "utf8");

  symlinkSync(outside, path.join(project, "ext"), "junction");
  symlinkSync(outside, path.join(project, "linkdir"), "junction");
  symlinkSync(
    path.join(project, "real"),
    path.join(project, "alias"),
    "junction",
  );

  const mod = await import("@/pages/variant/[slug]/[...file]");
  variantRoute = mod.GET as unknown as Route;
  const zipMod = await import("@/pages/api/export/[slug]/zip");
  zipRoute = zipMod.GET as unknown as Route;
  const canvasMod = await import("@/pages/api/export/[slug]/canvas");
  canvasRoute = canvasMod.POST as unknown as Route;
});

afterAll(() => cleanup());

describe("links inside a project", () => {
  it("does not serve a file reached through a link leading outside", async () => {
    const css = await serve("linked", "linkdir/secret.css");
    expect(css.status).toBe(404);
    const html = await serve("linked", "linkdir/secret.html");
    expect(html.status).toBe(404);
  });

  it("serves a file reached through a link that stays in the project", async () => {
    const response = await serve("linked", "alias/inner.html");
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toContain("project-inner");
  });

  it("serves a variant of the project but not a file beside it", async () => {
    const page = await serve("linked", "home.html");
    expect(page.status).toBe(200);
    const css = await serve("linked", "style.css");
    expect(css.status).toBe(404);
  });

  it("answers no path for a variant on a page linked outside the project", () => {
    expect(projects.variantPath("linked", "secret.html", "ext")).toBeNull();
  });

  it("answers no path for a variant that is itself a dangling link", () => {
    symlinkSync(
      path.join(dir, "..", "gone"),
      path.join(project, "dangling.html"),
      "junction",
    );
    expect(projects.variantPath("linked", "dangling.html")).toBeNull();
  });

  it("answers the path for a page linked inside the project", () => {
    expect(projects.variantPath("linked", "inner.html", "alias")).toBe(
      path.join(project, "alias", "inner.html"),
    );
  });

  it("answers the path on a page that does not exist yet", () => {
    expect(projects.variantPath("linked", "a.html", "newpage")).toBe(
      path.join(project, "newpage", "a.html"),
    );
    expect(existsSync(path.join(project, "newpage"))).toBe(false);
  });

  it("answers the path of a variant that does not exist yet", () => {
    expect(projects.variantPath("linked", "new.html")).toBe(
      path.join(project, "new.html"),
    );
  });

  it("keeps a page linked outside out of the archive", async () => {
    const response = await zip("linked");
    expect(response.status).toBe(200);
    const body = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(body).toContain("project-home");
    expect(body).toContain("project-inner");
    expect(body).not.toContain("outside-secret-html");
  });

  it("does not export a page linked outside", async () => {
    const response = await exportCanvas("linked", "ext");
    expect(response.status).toBe(409);
  });

  it("exports a page linked inside the project", async () => {
    const response = await exportCanvas("linked", "alias");
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toContain("project-inner");
  });
});

describe("the archive route", () => {
  it("refuses a request started by another site", async () => {
    const response = await zip("linked", { "Sec-Fetch-Site": "cross-site" });
    expect(response.status).toBe(403);
  });

  it("answers a request from the app itself", async () => {
    const response = await zip("linked", { "Sec-Fetch-Site": "same-origin" });
    expect(response.status).toBe(200);
  });
});

describe.runIf(WINDOWS)("Windows path aliases", () => {
  it("refuses a colon in a variant name", () => {
    expect(projects.isValidVariantFile("C:a.html")).toBe(false);
    expect(projects.isValidVariantFile("C:_hidden.html")).toBe(false);
    expect(projects.isValidVariantFile("page.html:stream.html")).toBe(false);
  });

  it("does not serve an NTFS stream of a file", async () => {
    const stream = await serve("linked", "home.html:x.html");
    expect(stream.status).toBe(404);
    const data = await serve("linked", "style.css::$DATA");
    expect(data.status).toBe(404);
  });

  it("does not serve metadata by its short name", async () => {
    const short = path.join(project, "_PRIVA~1.TXT");
    if (!existsSync(short)) return;
    const response = await serve("linked", "_PRIVA~1.TXT");
    expect(response.status).toBe(404);
  });
});

describe.skipIf(WINDOWS)("a colon outside Windows", () => {
  it("stays an ordinary character in a variant name", () => {
    expect(projects.isValidVariantFile("a:b.html")).toBe(true);
  });
});

describe("plain variant names", () => {
  it("keeps accepting a name with a tilde", () => {
    expect(projects.isValidVariantFile("hero~1.html")).toBe(true);
  });
});

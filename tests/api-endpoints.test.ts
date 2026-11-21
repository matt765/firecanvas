import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type CreateRoute = (context: {
  request: Request;
  redirect: (to: string) => Response;
}) => Promise<Response>;

type DeleteRoute = (context: {
  params: Record<string, string | undefined>;
}) => Promise<Response>;

type PatchRoute = (context: {
  params: Record<string, string | undefined>;
  request: Request;
}) => Promise<Response>;

type VariantRoute = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let POST!: CreateRoute;
let DELETE!: DeleteRoute;
let RENAME!: PatchRoute;
let DUPLICATE!: DeleteRoute;
let variant!: {
  DELETE: VariantRoute;
  PATCH: VariantRoute;
  POST: VariantRoute;
};

const redirect = (to: string) =>
  new Response(null, { status: 302, headers: { Location: to } });

const form = (fields: Record<string, string>): Request => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  return new Request("http://localhost/api/projects", {
    method: "POST",
    body,
  });
};

const create = (fields: Record<string, string>): Promise<Response> => {
  return POST({ request: form(fields), redirect });
};

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  POST = (await import("@/pages/api/projects/index"))
    .POST as unknown as CreateRoute;
  const project = await import("@/pages/api/projects/[slug]");
  DELETE = project.DELETE as unknown as DeleteRoute;
  RENAME = project.PATCH as unknown as PatchRoute;
  DUPLICATE = project.POST as unknown as DeleteRoute;
  variant =
    (await import("@/pages/api/variants/[slug]")) as unknown as typeof variant;
});

afterAll(() => cleanup());

describe("POST /api/projects", () => {
  const valid = { name: "My Landing", kind: "web", layout: "canvas" };

  it("creates the project and redirects to the list", async () => {
    const response = await create(valid);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/");
    expect(existsSync(path.join(dir, "my-landing", "_meta.json"))).toBe(true);
  });

  it("answers with the slug when asked for JSON", async () => {
    const request = form({ ...valid, name: "Json Landing" });
    request.headers.set("Accept", "application/json");
    const response = await POST({ request, redirect });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ slug: "json-landing" });
  });

  it("rejects a name that is too short", async () => {
    const response = await create({ ...valid, name: "a" });
    expect(response.status).toBe(400);
  });

  it("rejects an unknown layout", async () => {
    expect((await create({ ...valid, layout: "grid" })).status).toBe(400);
  });

  /** The form does not ask for a kind, so a project never picks a size for its variants. */
  it("ignores a kind sent by hand", async () => {
    const response = await create({
      ...valid,
      name: "Kindless",
      kind: "watch",
    });
    expect(response.status).toBe(302);
    const meta = JSON.parse(
      readFileSync(path.join(dir, "kindless", "_meta.json"), "utf8"),
    );
    expect(meta.kind).toBe("web");
  });

  it("rejects a name that slugifies to nothing usable", async () => {
    expect((await create({ ...valid, name: "!!!!" })).status).toBe(400);
    expect((await create({ ...valid, name: "--- ---" })).status).toBe(400);
  });

  it("reports a conflict instead of overwriting", async () => {
    makeProject(dir, "occupied", projectMeta("occupied"));
    const response = await create({ ...valid, name: "Occupied" });
    expect(response.status).toBe(409);
    await expect(response.text()).resolves.toMatch(/already exists/);
  });
});

describe("DELETE /api/projects/[slug]", () => {
  it("deletes an existing project", async () => {
    const project = makeProject(dir, "removable", projectMeta("removable"));
    writeVariant(project, "a.html");

    const response = await DELETE({ params: { slug: "removable" } });
    expect(response.status).toBe(204);
    expect(existsSync(project)).toBe(false);
  });

  it("answers 400 for a slug that is not a safe folder name", async () => {
    for (const slug of ["..", "a/b", "Upper"]) {
      const response = await DELETE({ params: { slug } });
      expect(response.status, `expected 400 for ${slug}`).toBe(400);
    }
  });

  it("answers 400 when no slug is given", async () => {
    const response = await DELETE({ params: { slug: undefined } });
    expect(response.status).toBe(400);
  });

  it("answers 404 for a project that is not there", async () => {
    const response = await DELETE({ params: { slug: "vanished" } });
    expect(response.status).toBe(404);
  });
});

const json = (body: unknown): Request => {
  return new Request("http://localhost/api/rename", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

const variantContext = (slug: string, file: string, body?: unknown) => {
  const url = new URL(
    "http://localhost/api/variants/" +
      slug +
      "?file=" +
      encodeURIComponent(file),
  );
  return { params: { slug }, request: json(body ?? {}), url };
};

describe("PATCH /api/projects/[slug]", () => {
  it("renames the project and answers with its new slug", async () => {
    const project = makeProject(dir, "before", projectMeta("before"));
    writeVariant(project, "a.html");

    const response = await RENAME({
      params: { slug: "before" },
      request: json({ name: "After All" }),
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      slug: "after-all",
      name: "After All",
    });
    expect(existsSync(path.join(dir, "after-all", "a.html"))).toBe(true);
  });

  it("removes the pictures of the old slug only, and only when the slug changes", async () => {
    const thumbs = path.join(dir, "_thumbs");
    mkdirSync(thumbs, { recursive: true });
    const picture = (name: string): string => {
      const file = path.join(thumbs, name);
      writeFileSync(file, "png", "utf8");
      return file;
    };
    makeProject(dir, "pictured", projectMeta("pictured"));
    makeProject(dir, "pictured-2", projectMeta("pictured-2"));
    const own = picture("pictured-0123abcd.png");
    const neighbour = picture("pictured-2-0123abcd.png");

    const relabel = await RENAME({
      params: { slug: "pictured" },
      request: json({ name: "Pictured" }),
    });
    expect(relabel.status).toBe(200);
    expect(existsSync(own)).toBe(true);

    const response = await RENAME({
      params: { slug: "pictured" },
      request: json({ name: "Renamed Pictured" }),
    });
    expect(response.status).toBe(200);
    expect(existsSync(own)).toBe(false);
    expect(existsSync(neighbour)).toBe(true);
    expect(existsSync(path.join(dir, "renamed-pictured"))).toBe(true);
  });

  it("rejects a name that is too short or not a string", async () => {
    makeProject(dir, "shorty", projectMeta("shorty"));
    for (const body of [{ name: "a" }, { name: 7 }, {}]) {
      const response = await RENAME({
        params: { slug: "shorty" },
        request: json(body),
      });
      expect(response.status).toBe(400);
    }
  });

  it("answers 409 when the new slug is taken", async () => {
    makeProject(dir, "one", projectMeta("one"));
    makeProject(dir, "two", projectMeta("two"));

    const response = await RENAME({
      params: { slug: "one" },
      request: json({ name: "Two" }),
    });
    expect(response.status).toBe(409);
  });

  it("answers 404 for a project that is not there", async () => {
    const response = await RENAME({
      params: { slug: "nowhere" },
      request: json({ name: "Somewhere" }),
    });
    expect(response.status).toBe(404);
  });
});

describe("POST /api/projects/[slug]", () => {
  it("duplicates the project", async () => {
    const project = makeProject(dir, "source", projectMeta("source"));
    writeVariant(project, "only.html");

    const response = await DUPLICATE({ params: { slug: "source" } });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      slug: "source-copy",
    });
    expect(existsSync(path.join(dir, "source-copy", "only.html"))).toBe(true);
  });

  it("answers 400 for an unsafe slug and 404 for a missing one", async () => {
    expect((await DUPLICATE({ params: { slug: "a/b" } })).status).toBe(400);
    expect((await DUPLICATE({ params: { slug: "missing" } })).status).toBe(404);
  });
});

describe("/api/variants/[slug]", () => {
  it("renames a variant", async () => {
    const project = makeProject(dir, "vary", projectMeta("vary"));
    writeVariant(project, "draft.html");

    const response = await variant.PATCH(
      variantContext("vary", "draft.html", { name: "Shipped" }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ file: "shipped.html" });
    expect(existsSync(path.join(project, "shipped.html"))).toBe(true);
  });

  it("duplicates a variant", async () => {
    const project = makeProject(dir, "vary2", projectMeta("vary2"));
    writeVariant(project, "hero.html");

    const response = await variant.POST(variantContext("vary2", "hero.html"));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ file: "hero-copy.html" });
    expect(existsSync(path.join(project, "hero-copy.html"))).toBe(true);
  });

  it("deletes a variant", async () => {
    const project = makeProject(dir, "vary3", projectMeta("vary3"));
    writeVariant(project, "spare.html");

    const response = await variant.DELETE(
      variantContext("vary3", "spare.html"),
    );
    expect(response.status).toBe(204);
    expect(existsSync(path.join(project, "spare.html"))).toBe(false);
  });

  it("answers 400 for a file name that is not a variant of the project", async () => {
    const project = makeProject(dir, "vary4", projectMeta("vary4"));
    writeVariant(project, "kept.html");

    for (const file of ["_meta.json", "../kept.html", "sub/kept.html"]) {
      const response = await variant.DELETE(variantContext("vary4", file));
      expect(response.status, file).toBe(400);
    }
    expect(existsSync(path.join(project, "kept.html"))).toBe(true);
  });

  it("answers 400 with no file and 404 for one that is gone", async () => {
    makeProject(dir, "vary5", projectMeta("vary5"));
    const bare = {
      params: { slug: "vary5" },
      request: json({}),
      url: new URL("http://localhost/api/variants/vary5"),
    };
    expect((await variant.DELETE(bare)).status).toBe(400);
    expect(
      (await variant.DELETE(variantContext("vary5", "ghost.html"))).status,
    ).toBe(404);
  });
});

describe("/api/projects/[slug]/pages", () => {
  type PagesRoute = (context: {
    params: Record<string, string | undefined>;
    request: Request;
    url: URL;
  }) => Promise<Response>;
  let route!: Record<"PUT" | "POST" | "PATCH" | "DELETE", PagesRoute>;

  beforeAll(async () => {
    route =
      (await import("@/pages/api/projects/[slug]/pages")) as unknown as typeof route;
  });

  const call = (
    method: keyof typeof route,
    slug: string,
    body?: unknown,
    dir?: string,
  ) => {
    const url = new URL(`http://localhost/api/projects/${slug}/pages`);
    if (dir) url.searchParams.set("dir", dir);
    return route[method]({ params: { slug }, request: json(body ?? {}), url });
  };

  const pagedProject = (slug: string, pages: string[] = []) => {
    const project = makeProject(
      dir,
      slug,
      projectMeta(slug, {
        pages: {
          enabled: true,
          rootName: "Home",
          list: pages.map((page) => ({ dir: page, name: page })),
        },
      }),
    );
    for (const page of pages) {
      mkdirSync(path.join(project, page), { recursive: true });
    }
  };

  it("turns pages on and answers them, refusing anything but a boolean", async () => {
    makeProject(dir, "switched", projectMeta("switched"));
    const response = await call("PUT", "switched", { enabled: true });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      pages: { enabled: true, rootName: "Home", list: [] },
    });
    expect((await call("PUT", "switched", { enabled: "yes" })).status).toBe(
      400,
    );
  });

  it("saves the switch in a single-view project too", async () => {
    makeProject(dir, "lone", projectMeta("lone", { layout: "single" }));
    expect((await call("PUT", "lone", { enabled: true })).status).toBe(200);
    expect((await call("PUT", "lone", { enabled: false })).status).toBe(200);
    expect(
      JSON.parse(readFileSync(path.join(dir, "lone", "_meta.json"), "utf8"))
        .pages.enabled,
    ).toBe(false);
  });

  it("creates a page, and refuses an empty or a taken name", async () => {
    pagedProject("growing");
    const created = await call("POST", "growing", { name: "Pricing" });
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toMatchObject({
      dir: "pricing",
      pages: { list: [{ dir: "pricing", name: "Pricing" }] },
    });
    expect(existsSync(path.join(dir, "growing", "pricing"))).toBe(true);

    expect((await call("POST", "growing", { name: "  " })).status).toBe(400);
    expect(
      (await call("POST", "growing", { name: "x".repeat(65) })).status,
    ).toBe(400);
    expect((await call("POST", "growing", {})).status).toBe(400);
    const taken = await call("POST", "growing", { name: "pricing" });
    expect(taken.status).toBe(409);
    await expect(taken.text()).resolves.toBe('Page "pricing" already exists');
  });

  it("renames a page, or the root page without a dir", async () => {
    pagedProject("renaming", ["pricing"]);
    const page = await call("PATCH", "renaming", { name: "Plans" }, "pricing");
    expect(page.status).toBe(200);
    expect((await page.json()).pages.list[0].name).toBe("Plans");

    const root = await call("PATCH", "renaming", { name: "Start" });
    expect((await root.json()).pages.rootName).toBe("Start");
    expect(
      (await call("PATCH", "renaming", { name: "X" }, "ghost")).status,
    ).toBe(404);
  });

  it("reorders the pages, and refuses an order that does not fit", async () => {
    pagedProject("ordering", ["pricing", "checkout"]);
    const reordered = await call("PUT", "ordering", {
      order: ["checkout", "pricing"],
    });
    expect(reordered.status).toBe(200);
    expect(
      (await reordered.json()).pages.list.map((p: { dir: string }) => p.dir),
    ).toEqual(["checkout", "pricing"]);

    expect((await call("PUT", "ordering", { order: "pricing" })).status).toBe(
      400,
    );
    expect((await call("PUT", "ordering", { order: [1, 2] })).status).toBe(400);
    expect((await call("PUT", "ordering", { order: ["pricing"] })).status).toBe(
      409,
    );
  });

  it("deletes a page's folder but never the root page or a path", async () => {
    pagedProject("paged", ["pricing"]);
    writeVariant(path.join(dir, "paged"), "home.html");
    writeVariant(path.join(dir, "paged", "pricing"), "cards.html");
    writeVariant(path.join(dir, "paged", "assets"), "helper.html");
    expect((await call("DELETE", "paged")).status).toBe(400);
    expect((await call("DELETE", "paged", {}, "")).status).toBe(400);
    for (const page of [
      "ghost",
      "assets",
      ".",
      "..",
      "../paged",
      "pricing/..",
      "pricing/../..",
      "..\\paged",
      path.join(dir, "paged"),
      "_meta.json",
    ]) {
      const refused = await call("DELETE", "paged", {}, page);
      expect(refused.status, page).toBe(404);
    }
    expect(existsSync(path.join(dir, "paged", "_meta.json"))).toBe(true);
    expect(existsSync(path.join(dir, "paged", "home.html"))).toBe(true);
    expect(existsSync(path.join(dir, "paged", "assets", "helper.html"))).toBe(
      true,
    );
    expect(existsSync(path.join(dir, "paged", "pricing", "cards.html"))).toBe(
      true,
    );

    const removed = await call("DELETE", "paged", {}, "pricing");
    expect(removed.status).toBe(200);
    expect((await removed.json()).pages.list).toEqual([]);
    expect(existsSync(path.join(dir, "paged", "pricing"))).toBe(false);
    expect(existsSync(path.join(dir, "paged", "home.html"))).toBe(true);
    expect(existsSync(path.join(dir, "paged", "assets", "helper.html"))).toBe(
      true,
    );
  });

  it("drops the card's picture only when the page held the cover", async () => {
    const thumbs = path.join(dir, "_thumbs");
    const picture = path.join(thumbs, "covers-0123abcd.png");
    const project = makeProject(
      dir,
      "covers",
      projectMeta("covers", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [
            { dir: "first", name: "First" },
            { dir: "second", name: "Second" },
          ],
        },
      }),
    );
    writeVariant(path.join(project, "first"), "one.html");
    writeVariant(path.join(project, "second"), "two.html");
    mkdirSync(thumbs, { recursive: true });
    writeFileSync(picture, "picture");

    await call("DELETE", "covers", {}, "second");
    expect(existsSync(picture)).toBe(true);
    await call("DELETE", "covers", {}, "first");
    expect(existsSync(picture)).toBe(false);
  });

  it("answers 400 for a bad slug and 404 for a missing project", async () => {
    expect((await call("PUT", "a..b", { enabled: true })).status).toBe(400);
    expect((await call("PUT", "missing", { enabled: true })).status).toBe(404);
    expect((await call("POST", "missing", { name: "Page" })).status).toBe(404);
  });
});

describe("/api/variants/[slug] on a page", () => {
  const onPage = (slug: string, file: string, page: string, body?: unknown) => {
    const context = variantContext(slug, file, body);
    context.url.searchParams.set("page", page);
    return context;
  };

  it("renames a variant inside the page folder", async () => {
    const project = makeProject(
      dir,
      "vary-pages",
      projectMeta("vary-pages", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(project, "draft.html");
    writeVariant(path.join(project, "pricing"), "draft.html");

    const response = await variant.PATCH(
      onPage("vary-pages", "draft.html", "pricing", { name: "Plans" }),
    );
    expect(response.status).toBe(200);
    expect(existsSync(path.join(project, "pricing", "plans.html"))).toBe(true);
    expect(existsSync(path.join(project, "draft.html"))).toBe(true);
  });

  it("answers 404 for a page that is not registered", async () => {
    const project = makeProject(
      dir,
      "vary-off",
      projectMeta("vary-off", {
        pages: {
          enabled: false,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(path.join(project, "pricing"), "kept.html");
    writeVariant(path.join(project, "assets"), "kept.html");

    for (const page of ["assets", "../vary-pages"]) {
      const response = await variant.DELETE(
        onPage("vary-off", "kept.html", page),
      );
      expect(response.status, page).toBe(404);
    }
    expect(existsSync(path.join(project, "pricing", "kept.html"))).toBe(true);
  });
});

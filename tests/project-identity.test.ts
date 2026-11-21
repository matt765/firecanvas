import {
  readdirSync,
  readFileSync,
  renameSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

type CreateRoute = (context: {
  request: Request;
  redirect: (to: string) => Response;
}) => Promise<Response>;

type ZipRoute = (context: {
  params: Record<string, string | undefined>;
}) => Promise<Response>;

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;
let create!: CreateRoute;
let exportZip!: ZipRoute;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  create = (await import("@/pages/api/projects/index"))
    .POST as unknown as CreateRoute;
  exportZip = (await import("@/pages/api/export/[slug]/zip"))
    .GET as unknown as ZipRoute;
});

afterAll(() => cleanup());

const OLD = new Date("2020-01-01T00:00:00.000Z");

const ageTree = (folder: string): void => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) ageTree(full);
    else utimesSync(full, OLD, OLD);
  }
};

const entryOf = async (slug: string) =>
  (await projects.getProjectsWithCounts()).find((p) => p.slug === slug);

const readMetaFile = (slug: string) =>
  JSON.parse(readFileSync(path.join(dir, slug, "_meta.json"), "utf8"));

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

describe("project names", { timeout: 30_000 }, () => {
  it("explains what a name with no Latin letter or digit lacks", async () => {
    const body = new FormData();
    body.append("name", "Привет мир");
    body.append("layout", "canvas");
    const response = await create({
      request: new Request("http://localhost/api/projects", {
        method: "POST",
        body,
      }),
      redirect: (to) =>
        new Response(null, { status: 302, headers: { Location: to } }),
    });
    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe(
      "Use at least one Latin letter or digit in the name",
    );
  });

  it("renames to a slug with no dash at either end and no underscore", async () => {
    makeProject(dir, "renamable", projectMeta("renamable"));
    const meta = await projects.renameProject("renamable", "-projekt_v2-");
    expect(meta?.slug).toBe("projekt-v2");
    expect(readMetaFile("projekt-v2").slug).toBe("projekt-v2");
  });
});

describe("the folder is the project's identity", { timeout: 30_000 }, () => {
  it("lists a folder copied by hand as a project of its own", async () => {
    const original = makeProject(
      dir,
      "landing",
      projectMeta("landing", { name: "Landing" }),
    );
    writeVariant(original, "a.html");
    const copy = makeProject(
      dir,
      "landing-2",
      projectMeta("landing", { name: "Landing" }),
    );
    writeVariant(copy, "a.html");

    const slugs = (await projects.getProjectsWithCounts()).map((p) => p.slug);
    expect(slugs.filter((slug) => slug === "landing")).toHaveLength(1);
    expect(slugs).toContain("landing-2");
    expect((await projects.getProjectMeta("landing-2"))?.slug).toBe(
      "landing-2",
    );
    /** Reading alone leaves the user's file as it was. */
    expect(readMetaFile("landing-2").slug).toBe("landing");
  });

  it("saves a change to the copy into the copy's own folder", async () => {
    makeProject(dir, "saved", projectMeta("saved"));
    makeProject(dir, "saved-2", projectMeta("saved"));

    await projects.setProjectLayout("saved-2", "single");

    expect(readMetaFile("saved-2")).toMatchObject({
      slug: "saved-2",
      layout: "single",
    });
    expect(readMetaFile("saved")).toMatchObject({
      slug: "saved",
      layout: "canvas",
    });
  });

  it("gives a _meta.json with no slug the folder's", async () => {
    const meta: Record<string, unknown> = projectMeta("unslugged");
    delete meta.slug;
    const root = makeProject(dir, "unslugged", meta);
    writeVariant(root, "a.html");
    expect((await entryOf("unslugged"))?.slug).toBe("unslugged");
  });
});

describe("a _meta.json with fields missing", { timeout: 30_000 }, () => {
  it("takes the folder's name and dates", async () => {
    const root = makeProject(dir, "pages-only", {
      pages: { enabled: false, rootName: "Home", list: [] },
    });
    writeVariant(root, "a.html");

    const entry = await entryOf("pages-only");
    expect(entry?.name).toBe("pages-only");
    expect(Date.parse(entry?.updatedAt ?? "")).not.toBeNaN();
    expect(Date.parse(entry?.createdAt ?? "")).not.toBeNaN();
    expect((await projects.getProjectMeta("pages-only"))?.name).toBe(
      "pages-only",
    );
  });

  it("dates an empty project with no dates by its folder", async () => {
    makeProject(dir, "dateless", { name: "Dateless" });
    const entry = await entryOf("dateless");
    expect(Date.parse(entry?.updatedAt ?? "")).not.toBeNaN();
  });

  it("treats a _meta.json that holds no object as missing", async () => {
    const root = makeProject(dir, "array-meta");
    writeVariant(root, "a.html");
    writeFileSync(path.join(root, "_meta.json"), "[]", "utf8");

    const entry = await entryOf("array-meta");
    expect(entry?.name).toBe("array-meta");
    expect(entry?.layout).toBe("canvas");
  });

  it("gives a missing or unknown layout the default one everywhere, without writing it", async () => {
    const cases: [string, string | undefined][] = [
      ["layoutless", undefined],
      ["odd-layout", "grid"],
    ];
    for (const [slug, layout] of cases) {
      const root = makeProject(dir, slug, {
        name: slug,
        ...(layout ? { layout } : {}),
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      });
      writeVariant(root, "home.html");
      writeVariant(path.join(root, "pricing"), "a.html");

      const entry = await entryOf(slug);
      expect(entry?.layout).toBe("canvas");
      expect(entry?.pageCount).toBe(2);
      expect((await projects.getProjectMeta(slug))?.layout).toBe("canvas");
      expect(readMetaFile(slug).layout).toBe(layout);
    }
  });

  it("passes the creation date on to the list", async () => {
    const root = makeProject(dir, "dated", projectMeta("dated"));
    writeVariant(root, "a.html");
    expect((await entryOf("dated"))?.createdAt).toBe(
      "2026-01-01T00:00:00.000Z",
    );
  });
});

describe("single layout with pages", { timeout: 30_000 }, () => {
  const singlePaged = (slug: string) =>
    makeProject(
      dir,
      slug,
      projectMeta(slug, {
        layout: "single",
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );

  it("counts every page and covers the root one first", async () => {
    const root = singlePaged("single-paged");
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");
    writeVariant(path.join(root, "pricing"), "b.html");

    const entry = await entryOf("single-paged");
    expect(entry?.variantCount).toBe(3);
    expect(entry?.pageCount).toBe(2);
    expect(entry?.storedVariantCount).toBe(3);
    expect(entry?.firstVariant).toBe("home.html");
    expect(readMetaFile("single-paged").pages.enabled).toBe(true);
  });

  it("takes the cover from the next page when the root one is empty", async () => {
    const root = singlePaged("single-empty-root");
    writeVariant(path.join(root, "pricing"), "a.html");

    const entry = await entryOf("single-empty-root");
    expect(entry?.variantCount).toBe(1);
    expect(entry?.firstVariant).toBe("pricing/a.html");
    expect((await projects.projectCover("single-empty-root"))?.page).toBe(
      "pricing",
    );
  });

  it("exports every page", async () => {
    const root = singlePaged("single-export");
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");
    writeVariant(path.join(root, "pricing"), "b.html");

    const response = await exportZip({ params: { slug: "single-export" } });
    expect(response.status).toBe(200);
    expect(zipNames(Buffer.from(await response.arrayBuffer())).sort()).toEqual([
      "home.html",
      "pricing/a.html",
      "pricing/b.html",
    ]);
  });

  it("keeps the pages of the canvas layout", async () => {
    const root = makeProject(
      dir,
      "canvas-paged",
      projectMeta("canvas-paged", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");
    expect((await entryOf("canvas-paged"))?.variantCount).toBe(2);
  });
});

describe("what does not count as an update", { timeout: 30_000 }, () => {
  const oldMeta = (slug: string) =>
    projectMeta(slug, { updatedAt: OLD.toISOString() });

  it("moves the date on a project rename", async () => {
    const root = makeProject(dir, "before-rename", oldMeta("before-rename"));
    writeVariant(root, "a.html");
    await projects.getProjectsWithCounts();
    ageTree(root);

    const before = Date.now();
    await projects.renameProject("before-rename", "After Rename");

    const entry = await entryOf("after-rename");
    expect(Date.parse(entry?.updatedAt ?? "")).toBeGreaterThanOrEqual(
      before - 1000,
    );
    /** The card's picture still goes stale: `_meta.json` was written. */
    expect(entry?.coverStamp).toBeGreaterThan(entry?.firstVariantMtime ?? 0);
  });

  it("leaves the date alone when the server first writes _order.json", async () => {
    const root = makeProject(dir, "agent-made", oldMeta("agent-made"));
    writeVariant(root, "a.html");
    writeVariant(root, "b.html");
    ageTree(root);

    expect((await entryOf("agent-made"))?.updatedAt).toBe(OLD.toISOString());
    expect((await entryOf("agent-made"))?.updatedAt).toBe(OLD.toISOString());
  });

  it("still counts a reorder made by the user", async () => {
    const root = makeProject(dir, "user-sorted", oldMeta("user-sorted"));
    writeVariant(root, "a.html");
    writeVariant(root, "b.html");
    await projects.getProjectsWithCounts();
    ageTree(root);

    await projects.setVariantOrder("user-sorted", ["b.html", "a.html"]);

    expect(
      Date.parse((await entryOf("user-sorted"))?.updatedAt ?? ""),
    ).toBeGreaterThan(OLD.getTime());
  });

  it("still counts a variant taken away by hand", async () => {
    const root = makeProject(dir, "hand-removed", oldMeta("hand-removed"));
    writeVariant(root, "a.html");
    writeVariant(root, "b.html");
    await projects.getProjectsWithCounts();
    ageTree(root);

    renameSync(path.join(root, "b.html"), path.join(root, "b.html.bak"));

    expect(
      Date.parse((await entryOf("hand-removed"))?.updatedAt ?? ""),
    ).toBeGreaterThan(OLD.getTime());
  });
});

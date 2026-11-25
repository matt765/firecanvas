import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  folderData,
  makeProject,
  pageData,
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

let dir!: string;
let projects!: ProjectsModule;
let pages!: typeof import("@/utils/pages");
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  pages = await import("@/utils/pages");
});

afterAll(() => cleanup());

const pagedProject = (slug: string): string =>
  makeProject(
    dir,
    slug,
    projectMeta(slug, {
      pages: { list: [{ dir: "pricing", name: "Pricing" }] },
    }),
  );

const linkedOutside = (slug: string): string => {
  const outside = path.join(dir, `..${slug}-outside`);
  mkdirSync(outside, { recursive: true });
  writeVariant(outside, "b.html");
  writeVariant(outside, "a.html");
  symlinkSync(outside, path.join(pagedProject(slug), "pricing"), "junction");
  return outside;
};

describe("a page folder that is a link out of the project", () => {
  it("still lists its variants but keeps no order for it", async () => {
    const outside = linkedOutside("listed");

    const listed = await projects.listVariants("listed", "pricing");
    expect([...listed].sort()).toEqual(["a.html", "b.html"]);
    expect(pageData(path.join(dir, "listed"), "pricing").order).toEqual([]);
    expect(existsSync(path.join(outside, PROJECT_FILE))).toBe(false);
  });

  it("refuses a new order and writes nothing there", async () => {
    const outside = linkedOutside("reordered");

    await expect(
      projects.setVariantOrder("reordered", ["b.html", "a.html"], "pricing"),
    ).resolves.toBeNull();
    expect(pageData(path.join(dir, "reordered"), "pricing").order).toEqual([]);
    expect(existsSync(path.join(outside, PROJECT_FILE))).toBe(false);
  });

  it("is still refused by a page delete with status 409", async () => {
    const outside = linkedOutside("deleted");

    await expect(pages.removePage("deleted", "pricing")).rejects.toMatchObject({
      status: 409,
    });
    expect(existsSync(path.join(outside, "a.html"))).toBe(true);
  });
});

describe("a page folder that stays in the project", () => {
  it("keeps its order for a real folder", async () => {
    const pricing = path.join(pagedProject("real"), "pricing");
    writeVariant(pricing, "a.html");

    await projects.setVariantOrder("real", ["a.html"], "pricing");
    expect(folderData(pricing).order).toEqual(["a.html"]);
  });

  it("keeps its order for a link inside the project", async () => {
    const root = pagedProject("inner");
    const shared = path.join(root, "shared");
    writeVariant(shared, "a.html");
    symlinkSync(shared, path.join(root, "pricing"), "junction");

    await projects.setVariantOrder("inner", ["a.html"], "pricing");
    expect(pageData(root, "pricing").order).toEqual(["a.html"]);
  });
});

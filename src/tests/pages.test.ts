import {
  existsSync,
  lstatSync,
  mkdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  pageData,
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  readProjectFile,
  trashFolders,
  useTempProjects,
  writeVariant,
  writeVariantsInTurn,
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

/** A project with one page, "pricing", besides the root one. */
const pagedProject = (slug: string, extra: Record<string, unknown> = {}) => {
  const root = makeProject(
    dir,
    slug,
    projectMeta(slug, {
      pages: {
        enabled: true,
        rootName: "Home",
        list: [{ dir: "pricing", name: "Pricing" }],
      },
      ...extra,
    }),
  );
  return { root, pricing: path.join(root, "pricing") };
};

describe("readPages", () => {
  it("reads a project without pages as one root page called Home", () => {
    expect(projects.readPages(null)).toEqual({
      enabled: false,
      rootName: "Home",
      list: [],
    });
    const meta = projectMeta("plain") as unknown as Parameters<
      typeof projects.readPages
    >[0];
    expect(projects.readPages(meta).list).toEqual([]);
  });

  it("keeps pages listed by hand on when the file does not say", () => {
    const meta = projectMeta("by-hand", {
      pages: { list: [{ dir: "pricing", name: "Pricing" }] },
    }) as unknown as Parameters<typeof projects.readPages>[0];
    expect(projects.readPages(meta).enabled).toBe(true);
  });

  it("drops entries that could not name a page folder and fills empty names", () => {
    const meta = projectMeta("messy", {
      pages: {
        enabled: true,
        rootName: "  ",
        list: [
          { dir: "../x", name: "Up" },
          { dir: "_hidden", name: "Hidden" },
          { dir: "A B", name: "Spaced" },
          "pricing",
          null,
          { dir: "pricing", name: "" },
          { dir: "pricing", name: "Again" },
          { dir: "checkout", name: "Checkout" },
        ],
      },
    }) as unknown as Parameters<typeof projects.readPages>[0];

    expect(projects.readPages(meta)).toEqual({
      enabled: true,
      rootName: "Home",
      list: [
        { dir: "pricing", name: "pricing" },
        { dir: "checkout", name: "Checkout" },
      ],
    });
  });
});

describe("variants of one page", () => {
  it("keeps the root listing to the project folder when pages are on", async () => {
    const { root, pricing } = pagedProject("rooted");
    writeVariant(root, "home.html");
    writeVariant(pricing, "cards.html");

    expect(await projects.listVariants("rooted")).toEqual(["home.html"]);
  });

  it("lists a page from its folder and orders it there", async () => {
    const { root, pricing } = pagedProject("ordered");
    writeVariant(root, "home.html");
    await writeVariantsInTurn(pricing, ["b.html", "a.html"]);
    await projects.listVariants("ordered");
    const rootOrder = JSON.stringify(pageData(root).order);

    expect(await projects.listVariants("ordered", "pricing")).toEqual([
      "b.html",
      "a.html",
    ]);
    expect(pageData(path.join(dir, "ordered"), "pricing").order).toEqual([
      "b.html",
      "a.html",
    ]);
    expect(JSON.stringify(pageData(root).order)).toBe(rootOrder);
  });

  it("keeps order and widths apart for the same file on two pages", async () => {
    const { root, pricing } = pagedProject("twins");
    for (const folder of [root, pricing]) {
      writeVariant(folder, "hero.html");
      writeVariant(folder, "alt.html");
    }

    await projects.setVariantOrder("twins", ["hero.html", "alt.html"]);
    await projects.setVariantOrder(
      "twins",
      ["alt.html", "hero.html"],
      "pricing",
    );
    await projects.setVariantWidth("twins", "hero.html", 393, "pricing");

    expect(await projects.listVariants("twins")).toEqual([
      "hero.html",
      "alt.html",
    ]);
    expect(await projects.listVariants("twins", "pricing")).toEqual([
      "alt.html",
      "hero.html",
    ]);
    expect(await projects.readVariantWidths("twins")).toEqual({});
    expect(await projects.readVariantWidths("twins", "pricing")).toEqual({
      "hero.html": 393,
    });
  });

  it("renames, duplicates and deletes inside the page folder", async () => {
    const { root, pricing } = pagedProject("acts");
    writeVariant(root, "draft.html");
    writeVariant(pricing, "draft.html");
    writeVariant(pricing, "other.html");
    await projects.listVariants("acts", "pricing");

    expect(
      await projects.renameVariant("acts", "draft.html", "Final", "pricing"),
    ).toBe("final.html");
    expect(existsSync(path.join(pricing, "final.html"))).toBe(true);
    expect(existsSync(path.join(root, "draft.html"))).toBe(true);
    expect(pageData(path.join(dir, "acts"), "pricing").order).toEqual([
      "final.html",
      "other.html",
    ]);

    expect(
      await projects.duplicateVariant("acts", "final.html", "pricing"),
    ).toBe("final-copy.html");
    expect(pageData(path.join(dir, "acts"), "pricing").order).toEqual([
      "final.html",
      "final-copy.html",
      "other.html",
    ]);

    expect(await projects.deleteVariant("acts", "other.html", "pricing")).toBe(
      true,
    );
    expect(existsSync(path.join(pricing, "other.html"))).toBe(false);
    expect(pageData(path.join(dir, "acts"), "pricing").order).toEqual([
      "final.html",
      "final-copy.html",
    ]);
  });
});

describe("page changes", () => {
  it("creates a folder and an entry, and refuses a second one", async () => {
    makeProject(dir, "maker", projectMeta("maker"));

    const created = await pages.createPage("maker", "Pricing Plans");
    expect(created?.dir).toBe("pricing-plans");
    expect(created?.pages.list).toEqual([
      { dir: "pricing-plans", name: "Pricing Plans" },
    ]);
    expect(existsSync(path.join(dir, "maker", "pricing-plans"))).toBe(true);
    expect(readProjectFile(path.join(dir, "maker")).pages).toHaveLength(1);

    await expect(pages.createPage("maker", "pricing plans")).rejects.toThrow(
      /already exists/,
    );
    await pages.createPage("maker", "Checkout");
    expect(readProjectFile(path.join(dir, "maker")).pages?.[1].dir).toBe(
      "checkout",
    );
  });

  it("refuses a name a file or a filled folder has, and takes over an empty folder", async () => {
    const root = makeProject(dir, "taker", projectMeta("taker"));
    writeFileSync(path.join(root, "notes"), "a file", "utf8");
    writeVariant(path.join(root, "gallery"), "kept.html");
    mkdirSync(path.join(root, "empty"));

    await expect(pages.createPage("taker", "Notes")).rejects.toMatchObject({
      status: 409,
    });
    await expect(pages.createPage("taker", "Gallery")).rejects.toMatchObject({
      status: 409,
    });
    expect(existsSync(path.join(root, "gallery", "kept.html"))).toBe(true);
    const taken = await pages.createPage("taker", "Empty");
    expect(taken?.dir).toBe("empty");
    await expect(pages.createPage("taker", "Assets")).rejects.toMatchObject({
      status: 400,
    });
    await expect(pages.createPage("taker", "!!!")).rejects.toMatchObject({
      status: 400,
    });
  });

  it("renames only the label, or the root page's without a dir", async () => {
    const { pricing } = pagedProject("labels");
    writeVariant(pricing, "cards.html");

    const renamed = await pages.renamePage("labels", "pricing", "Plans");
    expect(renamed?.list).toEqual([{ dir: "pricing", name: "Plans" }]);
    expect(existsSync(path.join(pricing, "cards.html"))).toBe(true);

    const root = await pages.renamePage("labels", null, "Landing");
    expect(root?.rootName).toBe("Landing");
    await expect(
      pages.renamePage("labels", "ghost", "Ghost"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("moves the folder with everything in it into the trash, and only that", async () => {
    const { root, pricing } = pagedProject("remover");
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "assets"), "logo.html");
    writeVariant(pricing, "cards.html");
    writeVariant(path.join(pricing, "images"), "nested.html");
    await projects.setVariantWidth("remover", "cards.html", 393, "pricing");

    const left = await pages.removePage("remover", "pricing");
    expect(left?.list).toEqual([]);
    expect(readProjectFile(path.join(dir, "remover")).pages).toEqual([]);
    expect(existsSync(pricing)).toBe(false);
    const trashed = trashFolders(dir, "remover-pricing");
    expect(trashed).toHaveLength(1);
    const kept = path.join(trashed[0], "pricing");
    expect(existsSync(path.join(kept, "cards.html"))).toBe(true);
    expect(existsSync(path.join(kept, "images", "nested.html"))).toBe(true);
    expect(existsSync(path.join(root, "home.html"))).toBe(true);
    expect(existsSync(path.join(root, "assets", "logo.html"))).toBe(true);
    await expect(pages.removePage("remover", "pricing")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("keeps the rest of the tabs in order", async () => {
    const { root, pricing } = pagedProject("middle");
    writeVariant(pricing, "cards.html");
    await pages.createPage("middle", "Checkout");
    await pages.createPage("middle", "About");

    const left = await pages.removePage("middle", "checkout");
    expect(left?.rootName).toBe("Home");
    expect(left?.list.map((entry) => entry.dir)).toEqual(["pricing", "about"]);
    expect(existsSync(path.join(root, "pricing"))).toBe(true);
    expect(existsSync(path.join(root, "about"))).toBe(true);
  });

  it("refuses the root page and anything not listed, deleting nothing", async () => {
    const { root, pricing } = pagedProject("guarded");
    writeVariant(root, "home.html");
    writeVariant(pricing, "cards.html");
    writeVariant(path.join(root, "assets"), "helper.html");

    for (const dir of [
      "",
      ".",
      "..",
      "../guarded",
      "pricing/..",
      "assets",
      root,
    ]) {
      await expect(
        pages.removePage("guarded", dir),
        JSON.stringify(dir),
      ).rejects.toMatchObject({ status: 404 });
    }
    expect(await pages.removePage("../guarded", "pricing")).toBeNull();
    expect(await pages.removePage("nowhere", "pricing")).toBeNull();
    expect(existsSync(path.join(root, PROJECT_FILE))).toBe(true);
    expect(existsSync(path.join(root, "home.html"))).toBe(true);
    expect(existsSync(path.join(root, "assets", "helper.html"))).toBe(true);
    expect(existsSync(path.join(pricing, "cards.html"))).toBe(true);
  });

  it("ignores a _project.json entry that points out of the project", async () => {
    const victim = makeProject(dir, "victim", projectMeta("victim"));
    writeVariant(victim, "keep.html");
    const root = makeProject(
      dir,
      "pointing",
      projectMeta("pointing", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [
            { dir: "../victim", name: "Up" },
            { dir: ".", name: "Self" },
            { dir: "", name: "Empty" },
          ],
        },
      }),
    );

    for (const entry of ["../victim", ".", ""]) {
      await expect(pages.removePage("pointing", entry)).rejects.toMatchObject({
        status: 404,
      });
    }
    expect(existsSync(path.join(victim, "keep.html"))).toBe(true);
    expect(existsSync(path.join(root, PROJECT_FILE))).toBe(true);
  });

  it("leaves a link alone instead of following it out of the project", async () => {
    const outside = makeProject(dir, "outside", projectMeta("outside"));
    writeVariant(outside, "keep.html");
    const { root, pricing } = pagedProject("linked");
    symlinkSync(outside, pricing, "junction");

    await expect(pages.removePage("linked", "pricing")).rejects.toMatchObject({
      status: 409,
    });
    expect(existsSync(path.join(outside, "keep.html"))).toBe(true);
    expect(lstatSync(pricing).isSymbolicLink()).toBe(true);
    expect(readProjectFile(path.join(dir, "linked")).pages).toHaveLength(1);
    expect(existsSync(path.join(root, PROJECT_FILE))).toBe(true);
  });

  it("does not follow a link inside the page folder", async () => {
    const outside = makeProject(dir, "beyond", projectMeta("beyond"));
    writeVariant(outside, "keep.html");
    const { pricing } = pagedProject("inner-link");
    writeVariant(pricing, "cards.html");
    symlinkSync(outside, path.join(pricing, "shared"), "junction");

    await pages.removePage("inner-link", "pricing");
    expect(existsSync(pricing)).toBe(false);
    expect(existsSync(path.join(outside, "keep.html"))).toBe(true);
  });

  it("refuses a file listed as a page", async () => {
    const { root, pricing } = pagedProject("filed");
    writeFileSync(pricing, "a file", "utf8");

    await expect(pages.removePage("filed", "pricing")).rejects.toMatchObject({
      status: 409,
    });
    expect(existsSync(pricing)).toBe(true);
    expect(existsSync(path.join(root, PROJECT_FILE))).toBe(true);
  });

  it("only takes the tab off when the folder is gone already", async () => {
    pagedProject("emptied");

    const left = await pages.removePage("emptied", "pricing");
    expect(left?.list).toEqual([]);
  });

  it("deletes nothing while _project.json cannot be read", async () => {
    const { root, pricing } = pagedProject("broken");
    writeVariant(pricing, "cards.html");
    writeFileSync(path.join(root, PROJECT_FILE), "{ not json", "utf8");

    await expect(pages.removePage("broken", "pricing")).rejects.toThrow(
      /could not be read/,
    );
    expect(existsSync(path.join(pricing, "cards.html"))).toBe(true);
  });

  it("starts empty when a deleted page is created again", async () => {
    const { pricing } = pagedProject("again");
    writeVariant(pricing, "cards.html");
    await projects.setVariantOrder("again", ["cards.html"], "pricing");
    await pages.removePage("again", "pricing");

    const created = await pages.createPage("again", "Pricing");
    expect(created?.dir).toBe("pricing");
    expect(existsSync(pricing)).toBe(true);
    expect(await projects.listVariants("again", "pricing")).toEqual([]);
    expect(pageData(path.dirname(pricing), "pricing").order).toEqual([]);
  });

  it("leaves an orphaned folder alone instead of bringing its variants back", async () => {
    const root = makeProject(dir, "orphan", projectMeta("orphan"));
    writeVariant(path.join(root, "pricing"), "old.html");

    await expect(pages.createPage("orphan", "Pricing")).rejects.toMatchObject({
      status: 409,
    });
    expect(existsSync(path.join(root, "pricing", "old.html"))).toBe(true);
  });

  it("reorders the pages, and refuses an order that misses or repeats one", async () => {
    pagedProject("shuffle");
    await pages.createPage("shuffle", "Checkout");

    const reordered = await pages.reorderPages("shuffle", [
      "checkout",
      "pricing",
    ]);
    expect(reordered?.list).toEqual([
      { dir: "checkout", name: "Checkout" },
      { dir: "pricing", name: "Pricing" },
    ]);
    expect(reordered?.rootName).toBe("Home");
    expect(
      readProjectFile(path.join(dir, "shuffle")).pages?.map(
        (p: { dir: string }) => p.dir,
      ),
    ).toEqual(["checkout", "pricing"]);

    for (const order of [
      ["checkout"],
      ["checkout", "checkout"],
      ["checkout", "ghost"],
    ]) {
      await expect(pages.reorderPages("shuffle", order)).rejects.toMatchObject({
        status: 409,
      });
    }
    expect(await pages.reorderPages("nowhere", [])).toBeNull();
  });

  it("shows the pages even when an older _project.json turned them off", async () => {
    makeProject(
      dir,
      "toggle",
      projectMeta("toggle", {
        layout: "single",
        pages: {
          enabled: false,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );

    expect(await projects.resolvePage("toggle", "pricing")).toBe("pricing");
    expect(await projects.resolvePage("toggle", "ghost")).toBeNull();
    expect(await projects.resolvePage("toggle", null)).toBe("");
    expect(await projects.resolvePage("toggle", "")).toBe("");
    expect(await projects.resolvePage("toggle", "../x")).toBeNull();
  });

  it("keeps every other field of _project.json", async () => {
    pagedProject("fields", { designSystem: "linear", custom: 7 });

    await pages.createPage("fields", "Checkout");
    await pages.renamePage("fields", null, "Landing");
    const meta = readProjectFile(path.join(dir, "fields"));
    expect(meta.designSystem).toBe("linear");
    expect(meta.custom).toBe(7);
    expect(meta.updatedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("loses no change when several run at once", async () => {
    makeProject(dir, "racing", projectMeta("racing"));

    await Promise.all([
      pages.createPage("racing", "One"),
      pages.createPage("racing", "Two"),
      projects.setProjectLayout("racing", "single"),
    ]);
    const meta = readProjectFile(path.join(dir, "racing"));
    expect(meta.pages?.map((p: { dir: string }) => p.dir).sort()).toEqual([
      "one",
      "two",
    ]);
    expect(meta.pagesEnabled).toBe(true);
    expect(meta.layout).toBe("single");
  });

  it("answers null for a project that is not there", async () => {
    expect(await pages.createPage("nowhere", "Page")).toBeNull();
  });
});

describe("projects with pages", () => {
  it("keep their pages and page folders through a rename and a copy", async () => {
    const { pricing } = pagedProject("carried");
    writeVariant(pricing, "cards.html");

    await projects.renameProject("carried", "Carried On");
    expect(readProjectFile(path.join(dir, "carried-on")).pages).toHaveLength(1);
    expect(await projects.listVariants("carried-on", "pricing")).toEqual([
      "cards.html",
    ]);

    const copy = await projects.duplicateProject("carried-on");
    expect(copy?.pages?.list).toEqual([{ dir: "pricing", name: "Pricing" }]);
    expect(await projects.listVariants(copy?.slug ?? "", "pricing")).toEqual([
      "cards.html",
    ]);
  });
});

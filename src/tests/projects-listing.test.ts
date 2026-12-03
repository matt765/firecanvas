import { readdirSync, utimesSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterAll(() => cleanup());

describe("getProjectsWithCounts", { timeout: 30_000 }, () => {
  it("names a folder it skips once, and leaves its own folders unmentioned", async () => {
    writeVariant(makeProject(dir, "Bad Name"), "one.html");
    makeProject(dir, "_cache-like");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      await projects.getProjectsWithCounts();
      await projects.getProjectsWithCounts();

      const named = warn.mock.calls.filter(([message]) =>
        String(message).includes('"Bad Name"'),
      );
      expect(named).toHaveLength(1);
      expect(String(named[0][0])).toContain("lowercase letters");
      expect(
        warn.mock.calls.some(([message]) =>
          String(message).includes("_cache-like"),
        ),
      ).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });

  it("counts variants, includes inferred projects and skips empty ones", async () => {
    const withMeta = makeProject(dir, "counted", projectMeta("counted"));
    writeVariant(withMeta, "one.html");
    writeVariant(withMeta, "two.html");

    const inferred = makeProject(dir, "inferred");
    writeVariant(inferred, "solo.html");

    makeProject(dir, "empty-and-bare");

    const all = await projects.getProjectsWithCounts();
    const bySlug = Object.fromEntries(all.map((p) => [p.slug, p] as const));

    expect(bySlug["counted"].variantCount).toBe(2);
    expect(bySlug["inferred"].variantCount).toBe(1);
    expect(bySlug["empty-and-bare"]).toBeUndefined();
  });

  it("names the first variant and its width for the thumbnail", async () => {
    const project = makeProject(dir, "thumbed", projectMeta("thumbed"));
    writeVariant(project, "a-first.html", { viewport: "pixel-8" });
    await new Promise((resolve) => setTimeout(resolve, 30));
    writeVariant(project, "b-second.html");

    const entry = (await projects.getProjectsWithCounts()).find(
      (p) => p.slug === "thumbed",
    );
    expect(entry?.firstVariant).toBe("a-first.html");
    expect(entry?.firstVariantWidth).toBe(412);
    expect(entry?.firstVariantHeight).toBe(915);
  });

  it("leaves the height unset when the variant does not declare one", async () => {
    const project = makeProject(dir, "widthonly", projectMeta("widthonly"));
    writeVariant(project, "only.html", { viewport: "393" });

    const entry = (await projects.getProjectsWithCounts()).find(
      (p) => p.slug === "widthonly",
    );
    /** A card fills that in itself; the file is not made to claim a height. */
    expect(entry?.firstVariantWidth).toBe(393);
    expect(entry?.firstVariantHeight).toBeNull();
  });

  it("shows the card at the width the canvas was set to", async () => {
    const project = makeProject(dir, "resized", projectMeta("resized"));
    writeVariant(project, "only.html", { viewport: "1440" });
    /** Dated in the past, so the width change is always later than the file. */
    ageTree(project);

    await projects.setVariantWidth("resized", "only.html", 393);
    const chosen = (await projects.getProjectsWithCounts()).find(
      (p) => p.slug === "resized",
    );
    expect(chosen?.firstVariantWidth).toBe(393);

    /** Zero puts it back to whatever the file itself declares. */
    await projects.setVariantWidth("resized", "only.html", 0);
    const back = (await projects.getProjectsWithCounts()).find(
      (p) => p.slug === "resized",
    );
    expect(back?.firstVariantWidth).toBe(1440);

    /** And the card's picture is stale from the moment the width moved. */
    expect(back?.coverStamp).toBeGreaterThan(back?.firstVariantMtime ?? 0);
  });

  it("sorts most recently updated first", async () => {
    makeProject(
      dir,
      "older",
      projectMeta("older", { updatedAt: "2020-01-01T00:00:00.000Z" }),
    );
    makeProject(
      dir,
      "newer",
      projectMeta("newer", { updatedAt: "2030-01-01T00:00:00.000Z" }),
    );

    const slugs = (await projects.getProjectsWithCounts()).map((p) => p.slug);
    expect(slugs.indexOf("newer")).toBeLessThan(slugs.indexOf("older"));
  });

  it("sorts dates written in another format by time, not as text", async () => {
    makeProject(
      dir,
      "offset-date",
      projectMeta("offset-date", { updatedAt: "2031-01-01T05:00:00+02:00" }),
    );
    makeProject(
      dir,
      "utc-date",
      projectMeta("utc-date", { updatedAt: "2031-01-01T04:00:00.000Z" }),
    );

    const all = await projects.getProjectsWithCounts();
    const slugs = all.map((p) => p.slug);
    expect(slugs.indexOf("utc-date")).toBeLessThan(
      slugs.indexOf("offset-date"),
    );
    expect(all.find((p) => p.slug === "offset-date")?.updatedAt).toBe(
      "2031-01-01T03:00:00.000Z",
    );
  });
});

const OLD = new Date("2020-01-01T00:00:00.000Z");

const ageTree = (folder: string): void => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) ageTree(full);
    else utimesSync(full, OLD, OLD);
  }
};

/** Listed first: the first listing writes the order itself, with today's date. */
const settle = async (root: string) => {
  await projects.getProjectsWithCounts();
  ageTree(root);
};

const updatedOf = async (slug: string) =>
  (await projects.getProjectsWithCounts()).find((p) => p.slug === slug)
    ?.updatedAt ?? "";

const oldMeta = (slug: string) =>
  projectMeta(slug, { updatedAt: OLD.toISOString() });

describe("getProjectsWithCounts updatedAt", { timeout: 60_000 }, () => {
  it("moves a project up when an agent adds a variant without touching _project.json", async () => {
    const worked = makeProject(dir, "agent-worked", oldMeta("agent-worked"));
    writeVariant(worked, "a.html");
    const idle = makeProject(dir, "agent-idle", oldMeta("agent-idle"));
    writeVariant(idle, "a.html");
    await settle(worked);
    ageTree(idle);

    writeVariant(worked, "b.html");

    const all = await projects.getProjectsWithCounts();
    const slugs = all.map((p) => p.slug);
    expect(slugs.indexOf("agent-worked")).toBeLessThan(
      slugs.indexOf("agent-idle"),
    );
    expect(Date.parse(await updatedOf("agent-worked"))).toBeGreaterThan(
      OLD.getTime(),
    );
    expect(await updatedOf("agent-idle")).toBe(OLD.toISOString());
  });

  it("counts an edit of an existing variant", async () => {
    const root = makeProject(dir, "edited", oldMeta("edited"));
    writeVariant(root, "a.html");
    await settle(root);

    writeVariant(root, "a.html", { body: "<h1>changed</h1>" });

    expect(Date.parse(await updatedOf("edited"))).toBeGreaterThan(
      OLD.getTime(),
    );
  });

  it("counts a reorder and a width chosen on the canvas", async () => {
    const reordered = makeProject(dir, "reordered", oldMeta("reordered"));
    writeVariant(reordered, "a.html");
    writeVariant(reordered, "b.html");
    await settle(reordered);
    await projects.setVariantOrder("reordered", ["b.html", "a.html"]);
    expect(Date.parse(await updatedOf("reordered"))).toBeGreaterThan(
      OLD.getTime(),
    );

    const resized = makeProject(dir, "resized-late", oldMeta("resized-late"));
    writeVariant(resized, "a.html");
    await settle(resized);
    await projects.setVariantWidth("resized-late", "a.html", 393);
    expect(Date.parse(await updatedOf("resized-late"))).toBeGreaterThan(
      OLD.getTime(),
    );
  });

  it("counts a variant renamed, deleted or duplicated in the app", async () => {
    const root = makeProject(dir, "managed", oldMeta("managed"));
    writeVariant(root, "a.html");
    writeVariant(root, "b.html");

    await settle(root);
    await projects.renameVariant("managed", "a.html", "renamed");
    expect(Date.parse(await updatedOf("managed"))).toBeGreaterThan(
      OLD.getTime(),
    );

    await settle(root);
    await projects.duplicateVariant("managed", "b.html");
    expect(Date.parse(await updatedOf("managed"))).toBeGreaterThan(
      OLD.getTime(),
    );

    await settle(root);
    await projects.deleteVariant("managed", "b.html");
    expect(Date.parse(await updatedOf("managed"))).toBeGreaterThan(
      OLD.getTime(),
    );
  });

  it("leaves the date alone for changes that touch no variant", async () => {
    const root = makeProject(dir, "restyled", oldMeta("restyled"));
    writeVariant(root, "a.html");
    await settle(root);

    await projects.setProjectLayout("restyled", "single");

    expect(await updatedOf("restyled")).toBe(OLD.toISOString());
  });
});

describe("getProjectsWithCounts with pages", { timeout: 30_000 }, () => {
  const paged = (slug: string, enabled: boolean) =>
    makeProject(
      dir,
      slug,
      projectMeta(slug, {
        pages: {
          enabled,
          rootName: "Home",
          list: [
            { dir: "pricing", name: "Pricing" },
            { dir: "checkout", name: "Checkout" },
          ],
        },
      }),
    );
  const entryOf = async (slug: string) =>
    (await projects.getProjectsWithCounts()).find((p) => p.slug === slug);

  it("sums the variants of every visible page and counts the pages", async () => {
    const root = paged("summed", true);
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");
    writeVariant(path.join(root, "pricing"), "b.html");
    writeVariant(path.join(root, "landing-assets"), "helper.html");

    const entry = await entryOf("summed");
    expect(entry?.variantCount).toBe(3);
    expect(entry?.pageCount).toBe(3);
    expect(entry?.firstVariant).toBe("home.html");
  });

  it("takes the cover from the next page when the root one is empty", async () => {
    const root = paged("covered", true);
    writeVariant(path.join(root, "checkout"), "pay.html", {
      viewport: "1440",
    });
    /** Dated in the past, so the width change is always later than the file. */
    ageTree(root);
    await projects.setVariantWidth("covered", "pay.html", 393, "checkout");

    const entry = await entryOf("covered");
    expect(entry?.firstVariant).toBe("checkout/pay.html");
    expect(entry?.firstVariantWidth).toBe(393);
    expect(entry?.coverStamp).toBeGreaterThan(entry?.firstVariantMtime ?? 0);
  });

  it("counts the root page alone while pages are off", async () => {
    const root = paged("hidden", false);
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");

    const entry = await entryOf("hidden");
    expect(entry?.variantCount).toBe(1);
    expect(entry?.pageCount).toBe(1);
    expect(entry?.firstVariant).toBe("home.html");

    const empty = paged("hidden-empty", false);
    writeVariant(path.join(empty, "pricing"), "a.html");
    const bare = await entryOf("hidden-empty");
    expect(bare?.variantCount).toBe(0);
    expect(bare?.firstVariant).toBeNull();
  });

  it("counts work on a hidden page as an update", async () => {
    const root = makeProject(
      dir,
      "hidden-worked",
      projectMeta("hidden-worked", {
        updatedAt: OLD.toISOString(),
        pages: {
          enabled: false,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(root, "home.html");
    writeVariant(path.join(root, "pricing"), "a.html");
    await settle(root);

    writeVariant(path.join(root, "pricing"), "b.html");

    expect(Date.parse(await updatedOf("hidden-worked"))).toBeGreaterThan(
      OLD.getTime(),
    );
  });

  it("counts the variants of every registered page as stored, for the delete dialog", async () => {
    const off = paged("stored-off", false);
    writeVariant(off, "home.html");
    writeVariant(path.join(off, "pricing"), "a.html");
    writeVariant(path.join(off, "checkout"), "b.html");
    writeVariant(path.join(off, "helper-assets"), "c.html");
    const hidden = await entryOf("stored-off");
    expect(hidden?.variantCount).toBe(1);
    expect(hidden?.storedVariantCount).toBe(3);

    const on = paged("stored-on", true);
    writeVariant(path.join(on, "pricing"), "a.html");
    const shown = await entryOf("stored-on");
    expect(shown?.variantCount).toBe(1);
    expect(shown?.storedVariantCount).toBe(1);

    const plain = makeProject(dir, "stored-plain", projectMeta("stored-plain"));
    writeVariant(plain, "only.html");
    expect((await entryOf("stored-plain"))?.storedVariantCount).toBe(1);
  });

  it("registers every page, even with pages off", () => {
    const pages = {
      enabled: false,
      rootName: "Home",
      list: [
        { dir: "pricing", name: "Pricing" },
        { dir: "checkout", name: "Checkout" },
      ],
    };
    expect(projects.registeredPages(pages)).toEqual([
      "",
      "pricing",
      "checkout",
    ]);
  });

  it("gives a project without pages one page", async () => {
    const root = makeProject(dir, "single-page", projectMeta("single-page"));
    writeVariant(root, "only.html");
    expect((await entryOf("single-page"))?.pageCount).toBe(1);
  });
});

import { readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
  writeVariantsInTurn,
} from "./helpers";

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterAll(() => cleanup());

const seed = (slug: string, files: string[]): string => {
  const project = makeProject(dir, slug, projectMeta(slug));
  for (const file of files) writeVariant(project, file);
  return project;
};

const savedOrder = (project: string): string[] => {
  return JSON.parse(
    readFileSync(path.join(project, projects.ORDER_FILE), "utf8"),
  );
};

describe("the variant index", () => {
  it("is written on first listing, in the order the files were made", async () => {
    const project = seed("first", []);
    await writeVariantsInTurn(project, ["beta.html", "alpha.html"]);

    await expect(projects.listVariants("first")).resolves.toEqual([
      "beta.html",
      "alpha.html",
    ]);
    expect(savedOrder(project)).toEqual(["beta.html", "alpha.html"]);
  });

  it("keeps an arranged order and appends what is new at the end", async () => {
    const project = seed("appended", ["a.html", "b.html"]);
    await projects.setVariantOrder("appended", ["b.html", "a.html"]);

    await writeVariantsInTurn(project, ["d.html", "c.html"]);

    await expect(projects.listVariants("appended")).resolves.toEqual([
      "b.html",
      "a.html",
      "d.html",
      "c.html",
    ]);
  });

  it("appends new variants oldest first, one at a time or in a batch", async () => {
    const project = seed("made", ["middle.html"]);
    await projects.listVariants("made");

    writeVariant(project, "zulu.html");
    await projects.listVariants("made");
    await writeVariantsInTurn(project, [
      "yankee.html",
      "alpha.html",
      "kilo.html",
    ]);

    await expect(projects.listVariants("made")).resolves.toEqual([
      "middle.html",
      "zulu.html",
      "yankee.html",
      "alpha.html",
      "kilo.html",
    ]);
    expect(savedOrder(project)).toEqual([
      "middle.html",
      "zulu.html",
      "yankee.html",
      "alpha.html",
      "kilo.html",
    ]);
  });

  it("drops names whose file is gone without disturbing the rest", async () => {
    const project = seed("gone", ["a.html", "b.html", "c.html"]);
    await projects.setVariantOrder("gone", ["c.html", "b.html", "a.html"]);

    unlinkSync(path.join(project, "b.html"));

    await expect(projects.listVariants("gone")).resolves.toEqual([
      "c.html",
      "a.html",
    ]);
    expect(savedOrder(project)).toEqual(["c.html", "a.html"]);
  });

  it("keeps one entry for a name the index holds twice", async () => {
    const project = seed("doubled", ["a.html", "b.html"]);
    writeFileSync(
      path.join(project, projects.ORDER_FILE),
      JSON.stringify(["b.html", "a.html", "b.html"]),
      "utf8",
    );

    await expect(projects.listVariants("doubled")).resolves.toEqual([
      "b.html",
      "a.html",
    ]);
    expect(savedOrder(project)).toEqual(["b.html", "a.html"]);
  });

  it("falls back to creation order when the index cannot be parsed", async () => {
    const project = seed("broken", []);
    await writeVariantsInTurn(project, ["b.html", "a.html"]);
    writeFileSync(
      path.join(project, projects.ORDER_FILE),
      "{ not json",
      "utf8",
    );

    await expect(projects.listVariants("broken")).resolves.toEqual([
      "b.html",
      "a.html",
    ]);
    expect(readFileSync(path.join(project, projects.ORDER_FILE), "utf8")).toBe(
      "{ not json",
    );
  });

  it("ignores duplicates and names that are not variants of the project", async () => {
    seed("noise", ["a.html", "b.html"]);

    await expect(
      projects.setVariantOrder("noise", [
        "b.html",
        "b.html",
        "../escape.html",
        "never-existed.html",
      ]),
    ).resolves.toEqual(["b.html", "a.html"]);
  });

  /**
   * One page load lists the same project from the page, the event stream and
   * the snapshot endpoint at once.
   */
  it("survives concurrent listings without leaving a temporary file", async () => {
    const project = seed("racy", ["a.html", "b.html", "c.html"]);

    const results = await Promise.all([
      projects.listVariants("racy"),
      projects.listVariants("racy"),
      projects.listVariants("racy"),
      projects.listVariants("racy"),
    ]);

    for (const listed of results) {
      expect(listed).toEqual(["a.html", "b.html", "c.html"]);
    }
    expect(savedOrder(project)).toEqual(["a.html", "b.html", "c.html"]);
    expect(readdirSync(project).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("settles on one order when reorders overlap", async () => {
    const project = seed("overlap", ["a.html", "b.html", "c.html"]);

    await Promise.all([
      projects.setVariantOrder("overlap", ["c.html", "b.html", "a.html"]),
      projects.setVariantOrder("overlap", ["b.html", "a.html", "c.html"]),
      projects.setVariantOrder("overlap", ["a.html", "c.html", "b.html"]),
    ]);

    expect(savedOrder(project).sort()).toEqual(["a.html", "b.html", "c.html"]);
    expect(readdirSync(project).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("keeps variants left out of a stale request, at the end", async () => {
    seed("partial", ["a.html", "b.html", "c.html"]);

    await expect(
      projects.setVariantOrder("partial", ["c.html"]),
    ).resolves.toEqual(["c.html", "a.html", "b.html"]);
  });
});

describe("the index follows what happens to a variant", () => {
  it("keeps a renamed variant in its place", async () => {
    seed("renamed", ["a.html", "b.html", "c.html"]);
    await projects.setVariantOrder("renamed", ["c.html", "b.html", "a.html"]);

    await projects.renameVariant("renamed", "b.html", "middle");

    await expect(projects.listVariants("renamed")).resolves.toEqual([
      "c.html",
      "middle.html",
      "a.html",
    ]);
  });

  it("puts a copy right after its original", async () => {
    seed("copied", ["a.html", "b.html"]);
    await projects.setVariantOrder("copied", ["b.html", "a.html"]);

    const copy = await projects.duplicateVariant("copied", "b.html");

    expect(copy).toBe("b-copy.html");
    await expect(projects.listVariants("copied")).resolves.toEqual([
      "b.html",
      "b-copy.html",
      "a.html",
    ]);
  });

  it("forgets a deleted variant", async () => {
    const project = seed("removed", ["a.html", "b.html"]);
    await projects.setVariantOrder("removed", ["b.html", "a.html"]);

    await projects.deleteVariant("removed", "b.html");

    expect(savedOrder(project)).toEqual(["a.html"]);
  });
});

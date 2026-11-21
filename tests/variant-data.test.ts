import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

type VariantRoute = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;
let deleteRoute!: VariantRoute;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  deleteRoute = (await import("@/pages/api/variants/[slug]"))
    .DELETE as unknown as VariantRoute;
});

afterAll(() => cleanup());

const seed = (slug: string, files: string[], meta = projectMeta(slug)) => {
  const project = makeProject(dir, slug, meta);
  for (const file of files) writeVariant(project, file);
  return project;
};

const notesOf = (project: string): { file: string }[] =>
  JSON.parse(readFileSync(path.join(project, "_notes.json"), "utf8")).notes;

const note = (file: string) => ({
  id: `id-${file}`,
  file,
  x: 1,
  y: 2,
  width: 1440,
  text: "Change it",
  anchor: null,
  done: false,
  createdAt: "2026-01-01T00:00:00.000Z",
});

describe("a variant's width follows its file", () => {
  it("moves to the new name on a rename", async () => {
    seed("w-rename", ["a.html", "b.html"]);
    await projects.setVariantWidth("w-rename", "a.html", 800);

    await projects.renameVariant("w-rename", "a.html", "Hero");

    expect(await projects.readVariantWidths("w-rename")).toEqual({
      "hero.html": 800,
    });
  });

  it("is copied to a duplicate", async () => {
    seed("w-copy", ["a.html"]);
    await projects.setVariantWidth("w-copy", "a.html", 800);

    const copy = await projects.duplicateVariant("w-copy", "a.html");

    expect(copy).toBe("a-copy.html");
    expect(await projects.readVariantWidths("w-copy")).toEqual({
      "a.html": 800,
      "a-copy.html": 800,
    });
  });

  it("does not hand a duplicate the width of an older file of its name", async () => {
    const project = seed("w-stale", ["a.html"]);
    writeFileSync(
      path.join(project, projects.WIDTHS_FILE),
      JSON.stringify({ "a-copy.html": 600 }),
      "utf8",
    );

    await projects.duplicateVariant("w-stale", "a.html");

    expect(await projects.readVariantWidths("w-stale")).toEqual({});
  });

  it("goes with a deleted variant", async () => {
    seed("w-delete", ["a.html", "b.html"]);
    await projects.setVariantWidth("w-delete", "a.html", 800);
    await projects.setVariantWidth("w-delete", "b.html", 900);

    await projects.deleteVariant("w-delete", "a.html");

    expect(await projects.readVariantWidths("w-delete")).toEqual({
      "b.html": 900,
    });
  });

  it("keeps a copy next to its original when a listing appended it first", async () => {
    const project = seed("w-race", ["a.html", "b.html"]);
    await projects.listVariants("w-race");
    writeFileSync(
      path.join(project, projects.ORDER_FILE),
      JSON.stringify(["a.html", "b.html", "a-copy.html"]),
      "utf8",
    );

    await projects.duplicateVariant("w-race", "a.html");

    await expect(projects.listVariants("w-race")).resolves.toEqual([
      "a.html",
      "a-copy.html",
      "b.html",
    ]);
  });
});

describe("one width for the whole project", () => {
  const paged = (slug: string) =>
    projectMeta(slug, {
      pages: {
        enabled: true,
        rootName: "Home",
        list: [{ dir: "pricing", name: "Pricing" }],
      },
    });

  it("is set on every page, and skipped where a file declares it", async () => {
    const project = seed("w-all", ["a.html"], paged("w-all"));
    const pricing = path.join(project, "pricing");
    writeVariant(pricing, "p.html");
    writeVariant(pricing, "phone.html", { viewport: "393x852" });

    expect(await projects.setProjectWidth("w-all", 393)).toBe(true);

    expect(await projects.readVariantWidths("w-all")).toEqual({
      "a.html": 393,
    });
    expect(await projects.readVariantWidths("w-all", "pricing")).toEqual({
      "p.html": 393,
    });
  });

  it("is cleared on every page with a zero", async () => {
    const project = seed("w-clear", ["a.html"], paged("w-clear"));
    writeVariant(path.join(project, "pricing"), "p.html");
    await projects.setVariantWidth("w-clear", "a.html", 800);
    await projects.setVariantWidth("w-clear", "p.html", 800, "pricing");

    await projects.setProjectWidth("w-clear", 0);

    expect(await projects.readVariantWidths("w-clear")).toEqual({});
    expect(await projects.readVariantWidths("w-clear", "pricing")).toEqual({});
  });

  it("reports a project that does not exist", async () => {
    expect(await projects.setProjectWidth("w-missing", 800)).toBe(false);
  });
});

describe("deleting a variant from the app", () => {
  it("removes its notes and keeps the others", async () => {
    const project = seed("n-delete", ["a.html", "b.html"]);
    writeFileSync(
      path.join(project, "_notes.json"),
      JSON.stringify({ version: 1, notes: [note("a.html"), note("b.html")] }),
      "utf8",
    );

    const url = new URL("http://localhost/api/variants/n-delete?file=a.html");
    const response = await deleteRoute({
      params: { slug: "n-delete" },
      request: new Request(url, { method: "DELETE" }),
      url,
    });

    expect(response.status).toBe(204);
    expect(notesOf(project).map((entry) => entry.file)).toEqual(["b.html"]);
  });
});

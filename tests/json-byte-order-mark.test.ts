import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

const BOM = "\uFEFF";

let dir!: string;
let projects!: ProjectsModule;
let notes!: typeof import("@/utils/notes");
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  notes = await import("@/utils/notes");
});

afterAll(() => cleanup());

const writeWithBom = (folder: string, name: string, value: unknown) =>
  writeFileSync(path.join(folder, name), BOM + JSON.stringify(value), "utf8");

describe("_*.json files saved with a byte order mark", () => {
  it("reads _meta.json and keeps its pages and layout", async () => {
    const project = makeProject(dir, "meta-bom");
    writeWithBom(
      project,
      "_meta.json",
      projectMeta("meta-bom", {
        layout: "single",
        pages: { list: [{ dir: "pricing", name: "Pricing" }] },
      }),
    );

    const meta = await projects.readProjectMeta("meta-bom");
    expect(meta?.layout).toBe("single");
    expect(projects.readPages(meta).list).toHaveLength(1);
  });

  it("lets a change through the check on _meta.json", async () => {
    const project = makeProject(dir, "check-bom");
    writeWithBom(project, "_meta.json", projectMeta("check-bom"));

    await expect(
      projects.checkMetaReadable("check-bom"),
    ).resolves.toBeUndefined();
  });

  it("honours _order.json", async () => {
    const project = makeProject(dir, "order-bom", projectMeta("order-bom"));
    writeVariant(project, "a.html");
    writeVariant(project, "b.html");
    writeWithBom(project, "_order.json", ["b.html", "a.html"]);

    await expect(projects.listVariants("order-bom")).resolves.toEqual([
      "b.html",
      "a.html",
    ]);
  });

  it("honours _widths.json", async () => {
    const project = makeProject(dir, "widths-bom", projectMeta("widths-bom"));
    writeWithBom(project, "_widths.json", { "a.html": 500 });

    await expect(projects.readVariantWidths("widths-bom")).resolves.toEqual({
      "a.html": 500,
    });
  });

  it("reads _notes.json and keeps its notes on the next write", async () => {
    const project = makeProject(dir, "notes-bom", projectMeta("notes-bom"));
    writeVariant(project, "a.html");
    const note = {
      id: "n1",
      file: "a.html",
      text: "first",
      x: 0,
      y: 0,
      width: 200,
      anchor: null,
      done: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    writeWithBom(project, "_notes.json", { version: 1, notes: [note] });

    const listed = await notes.listNotes("notes-bom");
    expect(listed).toHaveLength(1);

    await notes.deleteNote("notes-bom", "missing");
    const saved = readFileSync(path.join(project, "_notes.json"), "utf8");
    expect(saved).toContain("first");
  });

  it("still refuses a file that is broken, with or without the mark", async () => {
    const project = makeProject(dir, "still-broken");
    mkdirSync(project, { recursive: true });
    writeFileSync(path.join(project, "_meta.json"), `${BOM}{ not json`, "utf8");

    await expect(projects.checkMetaReadable("still-broken")).rejects.toThrow(
      /could not be read/,
    );
  });
});

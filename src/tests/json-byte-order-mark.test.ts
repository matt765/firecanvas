import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  toProjectFile,
  useTempProjects,
  writeVariant,
} from "./helpers";

const BOM = String.fromCharCode(0xfeff);

let dir!: string;
let projects!: ProjectsModule;
let notes!: typeof import("@/utils/notes");
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  notes = await import("@/utils/notes");
});

afterAll(() => cleanup());

/** Windows PowerShell 5.1 saves with a byte order mark when told `-Encoding utf8`. */
const writeWithBom = (folder: string, value: Record<string, unknown>) =>
  writeFileSync(
    path.join(folder, PROJECT_FILE),
    BOM + JSON.stringify(value),
    "utf8",
  );

describe("a _project.json saved with a byte order mark", () => {
  it("is read with its pages and layout", async () => {
    const project = makeProject(dir, "meta-bom");
    writeWithBom(
      project,
      toProjectFile(
        projectMeta("meta-bom", {
          layout: "single",
          pages: { list: [{ dir: "pricing", name: "Pricing" }] },
        }),
      ),
    );

    const meta = await projects.readProjectMeta("meta-bom");
    expect(meta?.layout).toBe("single");
    expect(projects.readPages(meta).list).toHaveLength(1);
  });

  it("lets a change through the check on it", async () => {
    const project = makeProject(dir, "check-bom");
    writeWithBom(project, toProjectFile(projectMeta("check-bom")));

    await expect(
      projects.checkMetaReadable("check-bom"),
    ).resolves.toBeUndefined();
  });

  it("honours its order", async () => {
    const project = makeProject(dir, "order-bom");
    writeVariant(project, "a.html");
    writeVariant(project, "b.html");
    writeWithBom(project, {
      ...toProjectFile(projectMeta("order-bom")),
      variants: { order: ["b.html", "a.html"] },
    });

    await expect(projects.listVariants("order-bom")).resolves.toEqual([
      "b.html",
      "a.html",
    ]);
  });

  it("honours its widths", async () => {
    const project = makeProject(dir, "widths-bom");
    writeWithBom(project, {
      ...toProjectFile(projectMeta("widths-bom")),
      variants: { widths: { "a.html": 500 } },
    });

    await expect(projects.readVariantWidths("widths-bom")).resolves.toEqual({
      "a.html": 500,
    });
  });

  it("reads its notes and keeps them on the next write", async () => {
    const project = makeProject(dir, "notes-bom");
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
    writeWithBom(project, {
      ...toProjectFile(projectMeta("notes-bom")),
      variants: { notes: [note] },
    });

    const listed = await notes.listNotes("notes-bom");
    expect(listed).toHaveLength(1);

    await notes.addNote("notes-bom", {
      file: "a.html",
      x: 1,
      y: 1,
      width: 200,
      text: "second",
      anchor: null,
    });
    const saved = readFileSync(path.join(project, PROJECT_FILE), "utf8");
    expect(saved).toContain("first");
    expect(saved).toContain("second");
    expect(saved.startsWith(BOM)).toBe(false);
  });

  it("still refuses a file that is broken, with or without the mark", async () => {
    const project = makeProject(dir, "still-broken");
    mkdirSync(project, { recursive: true });
    writeFileSync(path.join(project, PROJECT_FILE), `${BOM}{ not json`, "utf8");

    await expect(projects.checkMetaReadable("still-broken")).rejects.toThrow(
      /could not be read/,
    );
  });
});

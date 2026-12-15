import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  PROJECT_FILE,
  type ProjectsModule,
  readProjectFile,
  removeTempDir,
  useTempProjects,
  writeVariant,
} from "./helpers";

let dir!: string;
let appDir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  appDir = mkdtempSync(path.join(tmpdir(), "firecanvas-config-"));
  writeFileSync(
    path.join(appDir, "firecanvas.config.json"),
    JSON.stringify({ newProject: { layout: "single" } }),
    "utf8",
  );
  process.env.FIRECANVAS_ROOT_FOLDER = appDir;
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterAll(async () => {
  await cleanup();
  await removeTempDir(appDir);
});

const entryOf = async (slug: string) =>
  (await projects.getProjectsWithCounts()).find((p) => p.slug === slug);

describe("the layout of a project that does not name one", () => {
  it("takes the configured layout for a folder with no _project.json, without writing one into it", async () => {
    const root = makeProject(dir, "bare");
    writeVariant(root, "a.html");

    expect((await projects.getProjectMeta("bare"))?.layout).toBe("single");
    expect((await entryOf("bare"))?.layout).toBe("single");
    expect(
      !existsSync(path.join(root, PROJECT_FILE)) ||
        readProjectFile(root).layout === undefined,
    ).toBe(true);
  });

  it("takes the same layout for a _project.json that carries none", async () => {
    const root = makeProject(dir, "layoutless", { name: "Layoutless" });
    writeVariant(root, "a.html");

    expect((await projects.getProjectMeta("layoutless"))?.layout).toBe(
      "single",
    );
    expect((await entryOf("layoutless"))?.layout).toBe("single");
  });
});

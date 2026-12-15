import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PROJECT_FILE,
  projectMeta,
  removeTempDir,
  trashFolders,
} from "./helpers";

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
}) => Promise<Response>;

let root!: string;
const savedDir = process.env.FIRECANVAS_PROJECTS_FOLDER;

const STYLE = (name: string) => `---
name: ${name}
colors:
  canvas: "#ffffff"
  ink: "#111111"
  primary: "#5533ff"
---
`;

const addSystem = (id: string) => {
  const dir = path.join(root, "design-systems", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "DESIGN.md"), STYLE(id), "utf8");
};

const addProject = (slug: string) => {
  const dir = path.join(root, "projects", slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, PROJECT_FILE),
    JSON.stringify(projectMeta(slug)),
    "utf8",
  );
  return dir;
};

const designOf = (slug: string) =>
  path.join(root, "projects", slug, "DESIGN.md");

const put = async (
  slug: string,
  id: string | null,
  replaceOwn?: boolean,
): Promise<Response> => {
  const route = (await import("@/pages/api/projects/[slug]/design-system"))
    .PUT as unknown as Route;
  return route({
    params: { slug },
    request: new Request("http://localhost/api", {
      method: "PUT",
      body: JSON.stringify({ id, replaceOwn }),
    }),
  });
};

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "firecanvas-design-"));
  process.env.FIRECANVAS_PROJECTS_FOLDER = path.join(root, "projects");
  vi.resetModules();
  addSystem("alpha");
  addSystem("beta");
});

afterEach(async () => {
  if (savedDir === undefined) delete process.env.FIRECANVAS_PROJECTS_FOLDER;
  else process.env.FIRECANVAS_PROJECTS_FOLDER = savedDir;
  await removeTempDir(root);
});

describe("choosing a design system for a project", () => {
  it("copies the catalog file into the project, byte for byte", async () => {
    addProject("shop");
    const response = await put("shop", "alpha");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ designSystem: "alpha" });
    expect(readFileSync(designOf("shop"), "utf8")).toBe(STYLE("alpha"));
  });

  it("replaces an untouched copy with another style", async () => {
    addProject("shop");
    await put("shop", "alpha");
    const response = await put("shop", "beta");

    expect(response.status).toBe(200);
    expect(readFileSync(designOf("shop"), "utf8")).toBe(STYLE("beta"));
  });

  it("removes an untouched copy for no style", async () => {
    addProject("shop");
    await put("shop", "alpha");
    const response = await put("shop", null);

    expect(response.status).toBe(200);
    expect(existsSync(designOf("shop"))).toBe(false);
  });

  it("never replaces or removes a file that was changed", async () => {
    addProject("shop");
    writeFileSync(
      designOf("shop"),
      STYLE("alpha") + "\nMy own rule.\n",
      "utf8",
    );

    const replace = await put("shop", "beta");
    const remove = await put("shop", null);

    expect(replace.status).toBe(409);
    expect(remove.status).toBe(409);
    expect(await replace.text()).toContain("its own DESIGN.md");
    expect(readFileSync(designOf("shop"), "utf8")).toContain("My own rule.");
  });

  it("moves the project's own file into the trash once the user agreed", async () => {
    addProject("shop");
    writeFileSync(designOf("shop"), "# Own\n\nMy own rule.\n", "utf8");
    const replace = await put("shop", "beta", true);

    expect(replace.status).toBe(200);
    expect(readFileSync(designOf("shop"), "utf8")).toBe(STYLE("beta"));

    writeFileSync(designOf("shop"), "# Own\n\nMy second rule.\n", "utf8");
    const remove = await put("shop", null, true);

    expect(remove.status).toBe(200);
    expect(existsSync(designOf("shop"))).toBe(false);
    const trashed = trashFolders(path.join(root, "projects"), "shop-design-md");
    expect(trashed).toHaveLength(2);
    const kept = trashed.map((folder) =>
      readFileSync(path.join(folder, "DESIGN.md"), "utf8"),
    );
    expect(kept.sort()).toEqual([
      "# Own\n\nMy own rule.\n",
      "# Own\n\nMy second rule.\n",
    ]);
  });

  it("replaces or removes an untouched copy without the trash", async () => {
    addProject("shop");
    await put("shop", "alpha");
    await put("shop", "beta");
    await put("shop", null);

    expect(existsSync(designOf("shop"))).toBe(false);
    expect(existsSync(path.join(root, "projects", "_trash"))).toBe(false);
  });

  it("never removes a folder that carries the file's name", async () => {
    addProject("shop");
    mkdirSync(designOf("shop"));

    const response = await put("shop", "beta", true);

    expect(response.status).toBe(409);
    expect(existsSync(designOf("shop"))).toBe(true);
  });

  it("leaves _project.json as it was", async () => {
    const dir = addProject("shop");
    const before = readFileSync(path.join(dir, PROJECT_FILE), "utf8");
    await put("shop", "alpha");

    expect(readFileSync(path.join(dir, PROJECT_FILE), "utf8")).toBe(before);
  });

  it("answers 404 for a style outside the catalog or a missing project", async () => {
    addProject("shop");
    expect((await put("shop", "gamma")).status).toBe(404);
    expect((await put("ghost", "alpha")).status).toBe(404);
    expect(existsSync(designOf("shop"))).toBe(false);
  });
});

describe("what the picker is told about a project", () => {
  it("tells a catalog copy from the project's own file", async () => {
    addProject("shop");
    const { readProjectDesign } = await import("@/utils/project-design");
    expect(await readProjectDesign("shop")).toEqual({ kind: "none" });

    await put("shop", "alpha");
    expect(await readProjectDesign("shop")).toEqual({
      kind: "catalog",
      id: "alpha",
    });

    writeFileSync(designOf("shop"), STYLE("Mine"), "utf8");
    expect(await readProjectDesign("shop")).toMatchObject({
      kind: "own",
      readable: true,
      name: "Mine",
    });
  });

  it("does not read a file over the size limit", async () => {
    addProject("shop");
    writeFileSync(designOf("shop"), "x".repeat(1024 * 1024 + 1), "utf8");
    const { readProjectDesign } = await import("@/utils/project-design");

    expect(await readProjectDesign("shop")).toMatchObject({
      kind: "own",
      readable: false,
    });
  });
});

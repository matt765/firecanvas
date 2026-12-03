import { readdirSync } from "node:fs";

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

const faults = vi.hoisted(() => ({
  rename: null as Error | null,
  stat: null as ((file: string) => unknown) | null,
}));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    rename: async (...args: Parameters<typeof real.rename>) => {
      if (faults.rename) throw faults.rename;
      return real.rename(...args);
    },
    stat: async (...args: Parameters<typeof real.stat>) => {
      const faked = faults.stat?.(String(args[0]));
      return faked ?? real.stat(...args);
    },
  };
});

const coded = (code: string): Error => Object.assign(new Error(code), { code });

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;
let counter = 0;

const newProject = (): { slug: string; folder: string } => {
  const slug = `project-${++counter}`;
  return { slug, folder: makeProject(dir, slug, projectMeta(slug)) };
};

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterEach(() => {
  faults.rename = null;
  faults.stat = null;
  vi.restoreAllMocks();
});

afterAll(async () => {
  await cleanup();
});

/**
 * A name that differs only by case is one file on some systems and two on
 * others, so `stat` decides here and the test reads the same on both.
 */
describe("renaming a variant to another spelling of its name", () => {
  it("goes through when both spellings are one file", async () => {
    const { slug, folder } = newProject();
    writeVariant(folder, "Hero.html");
    writeVariant(folder, "hero.html");
    faults.stat = () => ({ dev: 1, ino: 7 });

    await expect(
      projects.renameVariant(slug, "Hero.html", "hero"),
    ).resolves.toBe("hero.html");

    const names = readdirSync(folder);
    expect(names).toContain("hero.html");
    expect(names).not.toContain("Hero.html");
  });

  it("is refused when they are two files", async () => {
    const { slug, folder } = newProject();
    writeVariant(folder, "Hero.html");
    writeVariant(folder, "hero.html");
    let ino = 0;
    faults.stat = () => ({ dev: 1, ino: ++ino });

    await expect(
      projects.renameVariant(slug, "Hero.html", "hero"),
    ).rejects.toBeInstanceOf(projects.ConflictError);
  });

  it("is refused when the same inode sits on another disk", async () => {
    const { slug, folder } = newProject();
    writeVariant(folder, "Hero.html");
    writeVariant(folder, "hero.html");
    let dev = 0;
    faults.stat = () => ({ dev: ++dev, ino: 7 });

    await expect(
      projects.renameVariant(slug, "Hero.html", "hero"),
    ).rejects.toThrow('Variant "hero.html" already exists');
  });

  it("is refused and logged when the two cannot be compared", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { slug, folder } = newProject();
    writeVariant(folder, "Hero.html");
    writeVariant(folder, "hero.html");
    faults.stat = () => {
      throw coded("ENOENT");
    };

    await expect(
      projects.renameVariant(slug, "Hero.html", "hero"),
    ).rejects.toThrow("already exists");
    expect(String(error.mock.calls[0][0])).toContain("Could not compare");
  });
});

describe("an action refused because something holds the file", () => {
  it("becomes a conflict that names the cause, and keeps the file", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { slug, folder } = newProject();
    writeVariant(folder, "a.html");
    const held = coded("EBUSY");
    faults.rename = held;

    const refused = await projects
      .deleteVariant(slug, "a.html")
      .catch((reason: unknown) => reason);

    expect(refused).toBeInstanceOf(projects.ConflictError);
    expect((refused as Error).message).toContain("in use by another program");
    expect((refused as Error).cause).toBe(held);
    expect(error).toHaveBeenCalledOnce();
    expect(readdirSync(folder)).toContain("a.html");
  });

  it("leaves any other failure as it was", async () => {
    const { slug, folder } = newProject();
    writeVariant(folder, "a.html");
    const full = coded("ENOSPC");
    faults.rename = full;

    await expect(projects.deleteVariant(slug, "a.html")).rejects.toBe(full);
  });
});

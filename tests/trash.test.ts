import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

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
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  readProjectFile,
  TRASH_FOLDER,
  useTempProjects,
  writeVariant,
} from "./helpers";

const faults = vi.hoisted(() => ({ rename: null as Error | null }));

/** A move that fails cannot be produced the same way on every system, so the refusal is raised by hand. */
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    rename: async (...args: Parameters<typeof real.rename>) => {
      if (faults.rename) throw faults.rename;
      return real.rename(...args);
    },
  };
});

type Route = (context: {
  params: Record<string, string | undefined>;
}) => Promise<Response>;

const coded = (code: string): Error => Object.assign(new Error(code), { code });

/** 2026-11-26 14:32:05 on the server's own clock. */
const MOMENT = new Date(2026, 10, 26, 14, 32, 5);
const STAMP = "2026-11-26-143205";

let dir!: string;
let projects!: ProjectsModule;
let pages!: typeof import("@/utils/pages");
let design!: typeof import("@/utils/project-design");
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  pages = await import("@/utils/pages");
  design = await import("@/utils/project-design");
});

afterEach(() => {
  faults.rename = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(() => cleanup());

const inTrash = (...parts: string[]): string =>
  path.join(dir, TRASH_FOLDER, ...parts);

const trashNames = (): string[] =>
  existsSync(inTrash()) ? readdirSync(inTrash()) : [];

/** Only the clock is frozen: the waits for a held file still run. */
const freezeClock = (): void => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(MOMENT);
};

const pagedProject = (slug: string): string =>
  makeProject(
    dir,
    slug,
    projectMeta(slug, {
      pages: {
        enabled: true,
        rootName: "Home",
        list: [{ dir: "pricing", name: "Pricing" }],
      },
    }),
  );

describe("what a delete leaves in the trash", () => {
  it("puts a variant under the time, the project and its name", async () => {
    freezeClock();
    const root = pagedProject("landing1");
    writeVariant(path.join(root, "pricing"), "aurora-dark.html");

    await expect(
      projects.deleteVariant("landing1", "aurora-dark.html", "pricing"),
    ).resolves.toBe(true);

    expect(existsSync(path.join(root, "pricing", "aurora-dark.html"))).toBe(
      false,
    );
    expect(
      existsSync(inTrash(`${STAMP}-landing1-aurora-dark`, "aurora-dark.html")),
    ).toBe(true);
  });

  it("puts a page under the time, the project and its folder", async () => {
    freezeClock();
    const root = pagedProject("landing2");
    writeVariant(path.join(root, "pricing"), "cards.html");

    const left = await pages.removePage("landing2", "pricing");

    expect(left?.list).toEqual([]);
    expect(existsSync(path.join(root, "pricing"))).toBe(false);
    expect(
      existsSync(inTrash(`${STAMP}-landing2-pricing`, "pricing", "cards.html")),
    ).toBe(true);
  });

  it("puts a project under the time and its slug", async () => {
    freezeClock();
    const root = makeProject(dir, "landing3", projectMeta("landing3"));
    writeVariant(root, "a.html");

    await expect(projects.deleteProject("landing3")).resolves.toBe(true);

    expect(existsSync(root)).toBe(false);
    const kept = inTrash(`${STAMP}-landing3`, "landing3");
    expect(existsSync(path.join(kept, "a.html"))).toBe(true);
    expect(readProjectFile(kept).name).toBe("landing3");
  });

  it("puts the project's own DESIGN.md under the time and the project", async () => {
    freezeClock();
    const root = makeProject(dir, "landing4", projectMeta("landing4"));
    writeFileSync(path.join(root, "DESIGN.md"), "# Own\n", "utf8");

    await expect(
      design.setProjectDesign("landing4", null, true),
    ).resolves.toEqual({ kind: "none" });

    expect(existsSync(path.join(root, "DESIGN.md"))).toBe(false);
    expect(
      readFileSync(inTrash(`${STAMP}-landing4-design-md`, "DESIGN.md"), "utf8"),
    ).toBe("# Own\n");
  });

  it("numbers a name that the same second already took", async () => {
    freezeClock();
    const root = pagedProject("landing5");
    writeVariant(root, "hero.html");
    writeVariant(path.join(root, "pricing"), "hero.html");

    await projects.deleteVariant("landing5", "hero.html");
    await projects.deleteVariant("landing5", "hero.html", "pricing");
    writeVariant(root, "hero.html");
    await projects.deleteVariant("landing5", "hero.html");

    for (const name of [
      `${STAMP}-landing5-hero`,
      `${STAMP}-landing5-hero-2`,
      `${STAMP}-landing5-hero-3`,
    ]) {
      expect(existsSync(inTrash(name, "hero.html")), name).toBe(true);
    }
  });
});

describe("the trash in the app", () => {
  it("never shows up on the project list, and is not warned about", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const root = makeProject(dir, "listed-gone", projectMeta("listed-gone"));
    writeVariant(root, "a.html");
    await projects.deleteProject("listed-gone");

    const listed = await projects.getProjectsWithCounts();

    expect(trashNames().length).toBeGreaterThan(0);
    expect(listed.some((entry) => entry.slug === "listed-gone")).toBe(false);
    expect(listed.some((entry) => entry.slug.startsWith("_"))).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("never serves a file from the trash as a variant", async () => {
    freezeClock();
    const root = makeProject(dir, "served-gone", projectMeta("served-gone"));
    writeVariant(root, "a.html");
    await projects.deleteVariant("served-gone", "a.html");
    const GET = (await import("@/pages/variant/[slug]/[...file]"))
      .GET as unknown as Route;

    for (const [slug, file] of [
      [TRASH_FOLDER, `${STAMP}-served-gone-a/a.html`],
      ["served-gone", `../${TRASH_FOLDER}/${STAMP}-served-gone-a/a.html`],
      ["served-gone", "a.html"],
    ]) {
      const response = await GET({ params: { slug, file } });
      expect(response.status, `${slug} ${file}`).toBe(404);
    }
  });
});

describe("a move into the trash that fails", () => {
  it("keeps the variant where it was", async () => {
    const root = makeProject(dir, "kept-variant", projectMeta("kept-variant"));
    writeVariant(root, "a.html");
    const before = trashNames();
    const full = coded("ENOSPC");
    faults.rename = full;

    await expect(projects.deleteVariant("kept-variant", "a.html")).rejects.toBe(
      full,
    );

    expect(existsSync(path.join(root, "a.html"))).toBe(true);
    expect(trashNames()).toEqual(before);
  });

  it("keeps the page folder and its tab", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const root = pagedProject("kept-page");
    writeVariant(path.join(root, "pricing"), "cards.html");
    const before = trashNames();
    faults.rename = coded("EBUSY");

    await expect(
      pages.removePage("kept-page", "pricing"),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/not deleted/),
    });

    expect(existsSync(path.join(root, "pricing", "cards.html"))).toBe(true);
    expect(readProjectFile(root).pages).toHaveLength(1);
    expect(trashNames()).toEqual(before);
  });

  it("keeps the project's own DESIGN.md", async () => {
    const root = makeProject(dir, "kept-design", projectMeta("kept-design"));
    writeFileSync(path.join(root, "DESIGN.md"), "# Own\n", "utf8");
    const before = trashNames();
    faults.rename = coded("ENOSPC");

    await expect(
      design.setProjectDesign("kept-design", null, true),
    ).rejects.toMatchObject({ code: "ENOSPC" });

    expect(readFileSync(path.join(root, "DESIGN.md"), "utf8")).toBe("# Own\n");
    expect(existsSync(path.join(root, PROJECT_FILE))).toBe(true);
    expect(trashNames()).toEqual(before);
  });
});

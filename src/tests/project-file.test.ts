import { statSync, utimesSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  pageData,
  projectMeta,
  type ProjectsModule,
  readProjectFile,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Route = (context: {
  params: Record<string, string>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;
let heightsRoute!: Route;
let compare!: typeof import("@/utils/project-file-diff").compareProjectFiles;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  heightsRoute = (await import("@/pages/api/projects/[slug]/heights"))
    .PUT as unknown as Route;
  ({ compareProjectFiles: compare } =
    await import("@/utils/project-file-diff"));
});

afterAll(() => cleanup());

const putHeights = (slug: string, body: unknown): Promise<Response> => {
  const url = new URL(`http://localhost/api/projects/${slug}/heights`);
  const request = new Request(url, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return heightsRoute({ params: { slug }, request, url });
};

const seed = (slug: string) => {
  const project = makeProject(dir, slug, projectMeta(slug));
  writeVariant(project, "a.html");
  writeVariant(project, "b.html");
  return project;
};

describe("measured heights", () => {
  it("are kept with the width they were measured at", async () => {
    const project = seed("measured");

    const response = await putHeights("measured", {
      heights: { "a.html": { width: 1440, height: 5124 } },
    });

    expect(response.status).toBe(204);
    const mtime = Math.trunc(statSync(path.join(project, "a.html")).mtimeMs);
    expect(pageData(project).heights).toEqual({
      "a.html": { width: 1440, height: 5124, mtime },
    });
    const [a] = await projects.listVariantsWithMtime("measured");
    expect(a.measuredHeight).toBe(5124);
  });

  it("stop counting once the file changes after the measurement", async () => {
    const project = seed("edited");
    await projects.recordHeights("edited", "", {
      "a.html": { width: 1440, height: 5124 },
    });

    const later = new Date(Date.now() + 60_000);
    utimesSync(path.join(project, "a.html"), later, later);

    const [a] = await projects.listVariantsWithMtime("edited");
    expect(a.measuredHeight).toBeNull();
  });

  it("keep counting a reading written before readings were dated", async () => {
    const project = makeProject(dir, "older", {
      ...projectMeta("older"),
      variants: { heights: { "a.html": { width: 1440, height: 3000 } } },
    });
    writeVariant(project, "a.html");

    const [a] = await projects.listVariantsWithMtime("older");
    expect(a.measuredHeight).toBe(3000);
  });

  it("go along with a duplicated variant and a duplicated project", async () => {
    seed("copied");
    await projects.recordHeights("copied", "", {
      "a.html": { width: 1440, height: 4200 },
    });

    const copy = await projects.duplicateVariant("copied", "a.html");
    const variants = await projects.listVariantsWithMtime("copied");
    expect(variants.find((v) => v.file === copy)?.measuredHeight).toBe(4200);

    const next = await projects.duplicateProject("copied");
    expect(next).not.toBeNull();
    const [first] = await projects.listVariantsWithMtime(next?.slug ?? "");
    expect(first.measuredHeight).toBe(4200);
  });

  it("stop counting once the variant is shown at another width", async () => {
    seed("rewidthed");
    await projects.recordHeights("rewidthed", "", {
      "a.html": { width: 1440, height: 5124 },
    });

    await projects.setVariantWidth("rewidthed", "a.html", 1024);

    const [a] = await projects.listVariantsWithMtime("rewidthed");
    expect(a.measuredHeight).toBeNull();
  });

  it("change neither date the project list sorts and draws by", async () => {
    const project = seed("undated");
    await projects.setVariantOrder("undated", ["b.html", "a.html"]);
    const before = readProjectFile(project);

    await projects.recordHeights("undated", "", {
      "a.html": { width: 1440, height: 3000 },
    });

    const after = readProjectFile(project);
    expect(after.arrangedAt).toBe(before.arrangedAt);
    expect(after.updatedAt).toBe(before.updatedAt);
  });

  it("follow a renamed variant and leave with a deleted one", async () => {
    const project = seed("following");
    await projects.recordHeights("following", "", {
      "a.html": { width: 1440, height: 4000 },
      "b.html": { width: 1440, height: 2000 },
    });

    await projects.renameVariant("following", "a.html", "c");
    await projects.deleteVariant("following", "b.html");

    expect(pageData(project).heights).toEqual({
      "c.html": { width: 1440, height: 4000 },
    });
  });

  it("leave out files that are not there and sizes out of range", async () => {
    const project = seed("filtered");

    await putHeights("filtered", {
      heights: {
        "ghost.html": { width: 1440, height: 100 },
        "a.html": { width: 1440, height: -5 },
        "b.html": { width: 1440, height: 900000 },
      },
    });

    expect(pageData(project).heights).toEqual({});
  });

  it("refuse a body without heights, and a page that is not there", async () => {
    seed("refusing");

    expect((await putHeights("refusing", { heights: [1] })).status).toBe(400);
    expect((await putHeights("refusing", {})).status).toBe(400);
    expect(
      (
        await putHeights("refusing", {
          heights: { "a.html": { width: 1440, height: 10 } },
          page: "ghost",
        })
      ).status,
    ).toBe(404);
  });
});

describe("what a change to the project file reports", () => {
  const base = {
    name: "p",
    variants: { order: ["a.html"], widths: {}, heights: {}, notes: [] },
    pages: [{ dir: "pricing", name: "Pricing", variants: { notes: [] } }],
  };
  const changed = (edit: (copy: typeof base) => void) => {
    const copy = structuredClone(base);
    edit(copy);
    return copy;
  };

  it("says nothing for measured heights alone", () => {
    const after = changed((copy) => {
      copy.variants.heights = { "a.html": { width: 1, height: 2 } } as never;
    });
    expect(compare(base, after)).toEqual({
      notes: [],
      order: false,
      other: false,
    });
  });

  it("names the page whose notes changed", () => {
    const after = changed((copy) => {
      copy.pages[0].variants.notes = [{ id: "n" }] as never;
    });
    expect(compare(base, after)).toEqual({
      notes: ["pricing"],
      order: false,
      other: false,
    });
  });

  it("tells the order apart from everything else", () => {
    expect(
      compare(
        base,
        changed((copy) => {
          copy.variants.order = ["b.html", "a.html"];
        }),
      ),
    ).toMatchObject({ order: true, other: false });
    expect(
      compare(
        base,
        changed((copy) => {
          copy.pages[0].name = "Plans";
        }),
      ),
    ).toMatchObject({ order: false, other: true });
  });

  it("says nothing when the server first makes a file only to keep an order", () => {
    expect(
      compare(null, { version: 1, variants: { order: ["a.html"] } }),
    ).toEqual({ notes: [], order: true, other: false });
  });
});

describe("one project file", () => {
  it("holds every page's data, and no page folder holds a file of its own", async () => {
    const project = makeProject(
      dir,
      "single-file",
      projectMeta("single-file", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(project, "a.html");
    writeVariant(path.join(project, "pricing"), "p.html");

    await projects.setVariantOrder("single-file", ["p.html"], "pricing");
    await projects.setVariantWidth("single-file", "p.html", 393, "pricing");

    expect(pageData(project, "pricing")).toMatchObject({
      order: ["p.html"],
      widths: { "p.html": 393 },
    });
    const { readdirSync } = await import("node:fs");
    expect(
      readdirSync(path.join(project, "pricing")).filter((name) =>
        name.endsWith(".json"),
      ),
    ).toEqual([]);
  });
});

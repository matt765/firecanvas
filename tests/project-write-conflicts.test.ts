import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  makeProject,
  pageData,
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writePageData,
  writeVariant,
} from "./helpers";

const failure = vi.hoisted(() => ({
  rename: null as ((to: string) => Error | null) | null,
  read: null as ((file: string) => Error | null) | null,
}));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      const error = failure.rename?.(to);
      if (error) throw error;
      return real.rename(from, to);
    },
    readFile: async (...args: Parameters<typeof real.readFile>) => {
      const error = failure.read?.(String(args[0]));
      if (error) throw error;
      return real.readFile(...args);
    },
  };
});

type Route = (context: {
  params: Record<string, string>;
  request: Request;
  url: URL;
}) => Promise<Response>;

const coded = (code: string): Error => Object.assign(new Error(code), { code });

const refuse =
  (name: string) =>
  (to: string): Error | null =>
    to.endsWith(name) ? coded("EBUSY") : null;

const put = (route: Route, slug: string, body: unknown): Promise<Response> => {
  const url = new URL(`http://localhost/api/projects/${slug}`);
  const request = new Request(url, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return route({ params: { slug }, request, url });
};

const onVariant = (
  route: Route,
  method: string,
  slug: string,
  file: string,
  body?: unknown,
): Promise<Response> => {
  const url = new URL(`http://localhost/api/variants/${slug}?file=${file}`);
  const request = new Request(url, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return route({ params: { slug }, request, url });
};

let dir!: string;
let cleanup!: () => Promise<void>;
let projects!: ProjectsModule;
let widthRoute!: Route;
let orderRoute!: Route;
let notesRoute!: Route;
let variants!: { PATCH: Route; DELETE: Route; POST: Route };

const note = (id: string, file: string) => ({
  id,
  file,
  x: 0,
  y: 0,
  width: 100,
  text: "kept",
  anchor: null,
  done: false,
  createdAt: "2026-01-01T00:00:00.000Z",
});

beforeAll(async () => {
  ({ dir, cleanup, projects } = await useTempProjects());
  widthRoute = (await import("@/pages/api/projects/[slug]/width"))
    .PUT as unknown as Route;
  orderRoute = (await import("@/pages/api/projects/[slug]/order"))
    .PUT as unknown as Route;
  notesRoute = (await import("@/pages/api/projects/[slug]/notes"))
    .GET as unknown as Route;
  variants =
    (await import("@/pages/api/variants/[slug]")) as unknown as typeof variants;
});

afterAll(() => cleanup());

beforeEach(() => {
  failure.rename = null;
  failure.read = null;
});

describe("two renames to one name", () => {
  it("never costs a file", async () => {
    const project = makeProject(dir, "race", projectMeta("race"));
    for (let round = 0; round < 25; round++) {
      writeVariant(project, `a${round}.html`, { body: `a${round}` });
      writeVariant(project, `b${round}.html`, { body: `b${round}` });

      const results = await Promise.allSettled([
        projects.renameVariant("race", `a${round}.html`, `same-${round}`),
        projects.renameVariant("race", `b${round}.html`, `same-${round}`),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(existsSync(path.join(project, `same-${round}.html`))).toBe(true);
      expect(
        existsSync(path.join(project, `a${round}.html`)) ||
          existsSync(path.join(project, `b${round}.html`)),
      ).toBe(true);
    }
  });
});

describe("a damaged _project.json", () => {
  const broken = '{ "name": "damaged", oops';

  const damaged = (slug: string) => {
    const project = makeProject(dir, slug, projectMeta(slug));
    writeVariant(project, "a.html");
    writeFileSync(path.join(project, PROJECT_FILE), broken, "utf8");
    return path.join(project, PROJECT_FILE);
  };

  it("refuses one width with a message and leaves the file", async () => {
    const file = damaged("widths-one");

    const response = await put(widthRoute, "widths-one", {
      file: "a.html",
      width: 800,
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toContain(PROJECT_FILE);
    expect(readFileSync(file, "utf8")).toBe(broken);
  });

  it("refuses the width of the whole project", async () => {
    const file = damaged("widths-all");

    const response = await put(widthRoute, "widths-all", {
      all: true,
      width: 800,
    });

    expect(response.status).toBe(409);
    expect(readFileSync(file, "utf8")).toBe(broken);
  });

  it("refuses a file that holds no object", async () => {
    const file = damaged("widths-list");
    writeFileSync(file, "[1]", "utf8");

    await expect(
      projects.setVariantWidth("widths-list", "a.html", 800),
    ).rejects.toBeInstanceOf(projects.ConflictError);
    expect(readFileSync(file, "utf8")).toBe("[1]");
  });

  it("still lists the variants, and renames the file but says the project file was not changed", async () => {
    const file = damaged("widths-rename");
    const project = path.dirname(file);

    expect(await projects.readVariantWidths("widths-rename")).toEqual({});
    expect(await projects.listVariants("widths-rename")).toEqual(["a.html"]);
    await expect(
      projects.renameVariant("widths-rename", "a.html", "b"),
    ).rejects.toBeInstanceOf(projects.ConflictError);

    expect(existsSync(path.join(project, "b.html"))).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(broken);
  });
});

describe("a file held by another program", () => {
  it("answers a width with a readable refusal", async () => {
    const project = makeProject(dir, "held-width", projectMeta("held-width"));
    writeVariant(project, "a.html");
    failure.rename = refuse(PROJECT_FILE);

    const response = await put(widthRoute, "held-width", {
      file: "a.html",
      width: 800,
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toContain("in use by another program");
  });

  it("answers the project's width with a readable refusal", async () => {
    const project = makeProject(dir, "held-all", projectMeta("held-all"));
    writeVariant(project, "a.html");
    failure.rename = refuse(PROJECT_FILE);

    const response = await put(widthRoute, "held-all", {
      all: true,
      width: 800,
    });

    expect(response.status).toBe(409);
  });

  it("answers an order with a readable refusal", async () => {
    const project = makeProject(dir, "held-order", projectMeta("held-order"));
    writeVariant(project, "a.html");
    failure.rename = refuse(PROJECT_FILE);

    const response = await put(orderRoute, "held-order", {
      order: ["a.html"],
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toContain("in use by another program");
  });

  it("keeps a real failure a server error", async () => {
    const project = makeProject(dir, "full-disk", projectMeta("full-disk"));
    writeVariant(project, "a.html");
    failure.rename = (to) =>
      to.endsWith(PROJECT_FILE) ? coded("ENOSPC") : null;

    const response = await put(orderRoute, "full-disk", {
      order: ["a.html"],
    });

    expect(response.status).toBe(500);
  });

  it("waits out a short hold on the project file", async () => {
    const project = makeProject(dir, "held-notes", projectMeta("held-notes"));
    writeVariant(project, "a.html");
    writePageData(project, "", { notes: [note("n1", "a.html")] });
    let refusals = 2;
    failure.read = (file) =>
      file.endsWith(PROJECT_FILE) && refusals-- > 0 ? coded("EBUSY") : null;

    const url = new URL("http://localhost/api/projects/held-notes/notes");
    const response = await notesRoute({
      params: { slug: "held-notes" },
      request: new Request(url),
      url,
    });

    expect(response.status).toBe(200);
    expect(refusals).toBeLessThan(0);
  });
});

/**
 * The order, the widths and the notes live in one file, so a file held by
 * another program refuses all of them at once: the variant itself has already
 * changed by then, and the answer says the project file was not saved.
 */
describe("a project file that cannot be written after the variant changed", () => {
  const prepared = async (slug: string) => {
    const project = makeProject(dir, slug, projectMeta(slug));
    writeVariant(project, "a.html");
    writeVariant(project, "b.html");
    await projects.setVariantOrder(slug, ["b.html", "a.html"]);
    await projects.setVariantWidth(slug, "a.html", 800);
    writePageData(project, "", { notes: [note("n1", "a.html")] });
    return project;
  };

  it("reports a rename", async () => {
    const project = await prepared("order-rename");
    failure.rename = refuse(PROJECT_FILE);

    const response = await onVariant(
      variants.PATCH,
      "PATCH",
      "order-rename",
      "a.html",
      { name: "c" },
    );

    expect(response.status).toBe(409);
    expect(await response.text()).toContain(PROJECT_FILE);
    expect(existsSync(path.join(project, "c.html"))).toBe(true);
  });

  it("reports a delete", async () => {
    const project = await prepared("order-delete");
    failure.rename = refuse(PROJECT_FILE);

    const response = await onVariant(
      variants.DELETE,
      "DELETE",
      "order-delete",
      "a.html",
    );

    expect(response.status).toBe(409);
    expect(readdirSync(project)).not.toContain("a.html");
  });

  it("reports a duplicate", async () => {
    const project = await prepared("order-copy");
    failure.rename = refuse(PROJECT_FILE);

    const response = await onVariant(
      variants.POST,
      "POST",
      "order-copy",
      "a.html",
    );

    expect(response.status).toBe(409);
    expect(existsSync(path.join(project, "a-copy.html"))).toBe(true);
  });

  it("carries the notes and the width along when nothing is held", async () => {
    const project = await prepared("order-follows");

    const response = await onVariant(
      variants.PATCH,
      "PATCH",
      "order-follows",
      "a.html",
      { name: "c" },
    );

    expect(response.status).toBe(200);
    const data = pageData(project);
    expect((data.notes[0] as { file: string }).file).toBe("c.html");
    expect(data.widths).toEqual({ "c.html": 800 });
    expect(data.order).toEqual(["b.html", "c.html"]);
  });
});

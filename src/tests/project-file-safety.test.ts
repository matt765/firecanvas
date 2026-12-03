import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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
  trashFolders,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Fault = (...paths: string[]) => Error | null | undefined;

const faults = vi.hoisted(() => ({}) as Record<string, Fault | undefined>);

/** A locked file cannot be produced the same way on every system, so the refusal is raised by hand. */
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const guard =
    <T extends unknown[], R>(
      name: string,
      original: (...args: T) => Promise<R>,
    ) =>
    async (...args: T): Promise<R> => {
      const paths = args.filter(
        (arg): arg is T[number] & string => typeof arg === "string",
      );
      const failure = faults[name]?.(...paths);
      if (failure) throw failure;
      return original(...args);
    };
  return {
    ...actual,
    copyFile: guard("copyFile", actual.copyFile),
    cp: guard("cp", actual.cp),
    readFile: guard("readFile", actual.readFile as typeof actual.readFile),
    rename: guard("rename", actual.rename),
    rm: guard("rm", actual.rm),
    writeFile: guard("writeFile", actual.writeFile),
  };
});

type Route = (context: unknown) => Promise<Response>;

const inUse = (code = "EBUSY"): Error =>
  Object.assign(new Error(`${code}: resource busy or locked`), { code });

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;
let createRoute!: Route;
let deleteRoute!: Route;
let duplicateRoute!: Route;
let variantRoute!: Record<"DELETE" | "PATCH" | "POST", Route>;
let layoutRoute!: Route;
let notesRoute!: Route;

/** The trash is where a delete is meant to leave things, so it is no leftover. */
const leftovers = (): string[] =>
  readdirSync(dir).filter(
    (name) => name.startsWith("_") && name !== TRASH_FOLDER,
  );

const quietly = () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
};

const form = (name: string): Request => {
  const body = new FormData();
  body.append("name", name);
  body.append("layout", "canvas");
  return new Request("http://localhost/api/projects", {
    method: "POST",
    body,
    headers: { Accept: "application/json" },
  });
};

const create = (name: string): Promise<Response> =>
  createRoute({ request: form(name), redirect: () => new Response(null) });

const variantContext = (slug: string, file: string, body?: unknown) => ({
  params: { slug },
  url: new URL(`http://localhost/api/variants/${slug}?file=${file}`),
  request: new Request("http://localhost/", {
    method: "PATCH",
    body: JSON.stringify(body ?? {}),
  }),
});

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  createRoute = (await import("@/pages/api/projects/index"))
    .POST as unknown as Route;
  const project = await import("@/pages/api/projects/[slug]");
  deleteRoute = project.DELETE as unknown as Route;
  duplicateRoute = project.POST as unknown as Route;
  variantRoute =
    (await import("@/pages/api/variants/[slug]")) as unknown as typeof variantRoute;
  layoutRoute = (await import("@/pages/api/projects/[slug]/layout"))
    .PUT as unknown as Route;
  notesRoute = (await import("@/pages/api/projects/[slug]/notes"))
    .GET as unknown as Route;
});

afterEach(() => {
  for (const key of Object.keys(faults)) delete faults[key];
  vi.restoreAllMocks();
});

afterAll(() => cleanup());

describe("a name held by a folder that is no project", () => {
  it("frees the slug of the static route for a real project", async () => {
    const created = await create("Create");
    expect(created.status).toBe(201);
    const removed = await deleteRoute({ params: { slug: "create" } });
    expect(removed.status).toBe(204);
    expect(existsSync(path.join(dir, "create"))).toBe(false);
  });

  it("takes over a folder with no variants and no _project.json", async () => {
    const folder = makeProject(dir, "leftover");
    writeFileSync(path.join(folder, "_order.json"), "[]\n");
    writeFileSync(path.join(folder, "notes.txt"), "kept");

    expect((await create("Leftover")).status).toBe(201);
    expect(readFileSync(path.join(folder, "notes.txt"), "utf8")).toBe("kept");
    expect(existsSync(path.join(folder, "_order.json"))).toBe(true);
    expect(existsSync(path.join(folder, PROJECT_FILE))).toBe(true);
    const listed = await projects.getProjectsWithCounts();
    expect(listed.some((entry) => entry.slug === "leftover")).toBe(true);
  });

  it("does not count a folder named like a variant", async () => {
    const folder = makeProject(dir, "dir-only");
    mkdirSync(path.join(folder, "old.html"));
    expect((await create("Dir Only")).status).toBe(201);
    expect(existsSync(path.join(folder, "old.html"))).toBe(true);
  });

  it("refuses a folder that holds a variant", async () => {
    const folder = makeProject(dir, "has-variant");
    writeVariant(folder, "a.html");
    expect((await create("Has Variant")).status).toBe(409);
    expect(existsSync(path.join(folder, PROJECT_FILE))).toBe(false);
  });

  it("refuses a folder whose _project.json cannot be read", async () => {
    const folder = makeProject(dir, "broken-meta");
    writeFileSync(path.join(folder, PROJECT_FILE), "{ not json");
    expect((await create("Broken Meta")).status).toBe(409);
    expect(readFileSync(path.join(folder, PROJECT_FILE), "utf8")).toBe(
      "{ not json",
    );
  });

  it("refuses a file with the name of the slug", async () => {
    writeFileSync(path.join(dir, "plain-file"), "kept");
    expect((await create("Plain File")).status).toBe(409);
    expect(readFileSync(path.join(dir, "plain-file"), "utf8")).toBe("kept");
  });

  it("refuses a link, which points outside the projects folder", async () => {
    const outside = makeProject(dir, "_outside");
    symlinkSync(outside, path.join(dir, "linked-away"), "junction");
    expect((await create("Linked Away")).status).toBe(409);
    expect(existsSync(path.join(outside, PROJECT_FILE))).toBe(false);
  });

  it.runIf(process.platform === "win32")(
    "refuses a folder that differs only by case, which the list would skip",
    async () => {
      const folder = makeProject(dir, "Mixed-Case");
      expect((await create("Mixed Case")).status).toBe(409);
      expect(existsSync(path.join(folder, PROJECT_FILE))).toBe(false);
    },
  );
});

describe("deleting a project that something holds", () => {
  const fill = (slug: string): string => {
    const folder = makeProject(dir, slug, projectMeta(slug));
    writeVariant(folder, "a.html");
    writeVariant(folder, "b.html");
    return folder;
  };

  it("answers 409 and keeps every file", async () => {
    quietly();
    const folder = fill("locked");
    faults.rename = () => inUse();

    const response = await deleteRoute({ params: { slug: "locked" } });

    expect(response.status).toBe(409);
    await expect(response.text()).resolves.toMatch(/in use/);
    expect(readdirSync(folder).sort()).toEqual([
      "_project.json",
      "a.html",
      "b.html",
    ]);
  });

  it("waits out a hold that ends in a moment", async () => {
    const folder = fill("brief-hold");
    let refusals = 3;
    faults.rename = () => (refusals-- > 0 ? inUse("EPERM") : null);

    await expect(projects.deleteProject("brief-hold")).resolves.toBe(true);
    expect(existsSync(folder)).toBe(false);
    expect(trashFolders(dir, "brief-hold")).toHaveLength(1);
  });

  it("leaves no working folder behind", async () => {
    const before = leftovers();
    fill("clean-exit");
    await projects.deleteProject("clean-exit");
    expect(leftovers()).toEqual(before);
  });

  it("keeps the folder in place and never removes it when the move fails", async () => {
    quietly();
    const folder = fill("half-gone");
    const before = leftovers();
    const removed: string[] = [];
    faults.rename = () => inUse();
    faults.rm = (...paths) => {
      removed.push(...paths);
      return null;
    };

    await expect(projects.deleteProject("half-gone")).rejects.toThrow(/in use/);
    expect(readdirSync(folder).sort()).toEqual([
      "_project.json",
      "a.html",
      "b.html",
    ]);
    expect(trashFolders(dir, "half-gone")).toEqual([]);
    expect(removed).toEqual([]);
    expect(leftovers()).toEqual(before);
  });

  it("reports a project another delete just took as gone", async () => {
    fill("raced");
    faults.rename = () =>
      Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    await expect(projects.deleteProject("raced")).resolves.toBe(false);
  });

  it.runIf(process.platform === "win32")(
    "answers 409 for a real process working inside the folder",
    async () => {
      quietly();
      const folder = fill("real-hold");
      const holder = spawn(
        process.execPath,
        ["-e", "console.log('ready');setTimeout(()=>{},15000)"],
        { cwd: folder, stdio: ["ignore", "pipe", "ignore"] },
      );
      try {
        await new Promise((resolve) => holder.stdout.once("data", resolve));
        await expect(projects.deleteProject("real-hold")).rejects.toThrow(
          /in use/,
        );
        expect(readdirSync(folder)).toContain("_project.json");
      } finally {
        holder.kill();
        await new Promise((resolve) => holder.once("exit", resolve));
      }
    },
    15_000,
  );
});

describe("duplicating a project", () => {
  const source = (slug: string): string => {
    const folder = makeProject(
      dir,
      slug,
      projectMeta(slug, { name: "Source" }),
    );
    writeVariant(folder, "a.html");
    writeVariant(folder, "assets/b.html");
    return folder;
  };

  it("copies into a folder whose name cannot be a slug", async () => {
    source("temp-named");
    let target = "";
    faults.cp = (_from, to) => {
      target = to ?? "";
      return null;
    };
    await projects.duplicateProject("temp-named");
    expect(projects.isValidSlug(path.basename(target))).toBe(false);
    expect(path.dirname(target)).toBe(dir);
  });

  it("leaves nothing when the copy stops halfway", async () => {
    quietly();
    source("interrupted");
    const before = leftovers();
    faults.cp = (_from, to) => {
      if (to) makeProject(path.dirname(to), path.basename(to));
      if (to) writeFileSync(path.join(to, "a.html"), "partial");
      return Object.assign(new Error("EPERM: symlink"), {
        code: "EPERM",
        syscall: "symlink",
      });
    };

    const response = await duplicateRoute({ params: { slug: "interrupted" } });

    expect(response.status).toBe(500);
    expect(existsSync(path.join(dir, "interrupted-copy"))).toBe(false);
    expect(leftovers()).toEqual(before);
  });

  it("leaves nothing when the finished copy cannot take its name", async () => {
    quietly();
    source("unmoved");
    const before = leftovers();
    faults.rename = (_from, to) =>
      to?.endsWith("unmoved-copy") ? inUse() : null;

    const response = await duplicateRoute({ params: { slug: "unmoved" } });

    expect(response.status).toBe(409);
    expect(existsSync(path.join(dir, "unmoved-copy"))).toBe(false);
    expect(leftovers()).toEqual(before);
  });

  it("ends a copy of a real junction whole or not at all", async () => {
    quietly();
    const folder = source("real-link");
    const outside = makeProject(dir, "_linked-target");
    writeFileSync(path.join(outside, "x.css"), "a{}");
    symlinkSync(outside, path.join(folder, "linked"), "junction");
    const before = leftovers();

    const response = await duplicateRoute({ params: { slug: "real-link" } });

    const copy = path.join(dir, "real-link-copy");
    expect(leftovers()).toEqual(before);
    expect(readdirSync(outside)).toEqual(["x.css"]);
    if (response.status === 201) {
      expect(readdirSync(copy)).toContain("_project.json");
    } else {
      expect(existsSync(copy)).toBe(false);
    }
  });

  it("writes the copy's own _project.json before it appears", async () => {
    source("whole");
    const meta = await projects.duplicateProject("whole");
    expect(meta?.slug).toBe("whole-copy");
    const written = readProjectFile(path.join(dir, "whole-copy"));
    expect(written.slug).toBeUndefined();
    expect(written.name).toBe("Source copy");
    expect(written.createdAt).not.toBe(projectMeta("whole").createdAt);
    expect(existsSync(path.join(dir, "whole-copy", "assets", "b.html"))).toBe(
      true,
    );
  });

  it("shortens a long name so the copy still has a valid slug", async () => {
    const long = "l".repeat(64);
    source(long);
    const meta = await projects.duplicateProject(long);
    expect(meta?.slug).toBe(`${"l".repeat(55)}-copy`);
  });

  it("gives copies made at once a folder each", async () => {
    source("many");
    const copies = await Promise.all(
      Array.from({ length: 6 }, () => projects.duplicateProject("many")),
    );
    const slugs = copies.map((meta) => meta?.slug);
    expect(new Set(slugs).size).toBe(6);
    for (const slug of slugs) {
      expect(readdirSync(path.join(dir, slug ?? ""))).toContain("a.html");
    }
  });
});

describe("a file that something holds", () => {
  const withVariant = (slug: string): string => {
    const folder = makeProject(dir, slug, projectMeta(slug));
    writeVariant(folder, "a.html");
    return folder;
  };

  it("answers 409 when deleting a variant", async () => {
    quietly();
    const folder = withVariant("held-delete");
    faults.rename = () => inUse();
    const response = await variantRoute.DELETE(
      variantContext("held-delete", "a.html"),
    );
    expect(response.status).toBe(409);
    await expect(response.text()).resolves.toMatch(/in use/);
    expect(existsSync(path.join(folder, "a.html"))).toBe(true);
  });

  it("answers 409 when renaming a variant", async () => {
    quietly();
    const folder = withVariant("held-rename");
    faults.rename = (_from, to) => (to?.endsWith("next.html") ? inUse() : null);
    const response = await variantRoute.PATCH(
      variantContext("held-rename", "a.html", { name: "next" }),
    );
    expect(response.status).toBe(409);
    expect(existsSync(path.join(folder, "a.html"))).toBe(true);
  });

  it("answers 409 when duplicating a variant", async () => {
    quietly();
    withVariant("held-copy");
    faults.copyFile = () => inUse();
    const response = await variantRoute.POST(
      variantContext("held-copy", "a.html"),
    );
    expect(response.status).toBe(409);
  });

  it("answers 409 when _project.json cannot be written", async () => {
    quietly();
    withVariant("held-meta");
    faults.writeFile = () => inUse("EACCES");
    const response = await layoutRoute({
      params: { slug: "held-meta" },
      request: new Request("http://localhost/", {
        method: "PUT",
        body: JSON.stringify({ layout: "single" }),
      }),
    });
    expect(response.status).toBe(409);
    await expect(response.text()).resolves.toMatch(/in use/);
  });

  it("answers 409 when the notes cannot be read", async () => {
    quietly();
    withVariant("held-notes");
    faults.readFile = (file) =>
      file?.endsWith(PROJECT_FILE) ? inUse("EPERM") : null;
    const response = await notesRoute({
      params: { slug: "held-notes" },
      url: new URL("http://localhost/api/projects/held-notes/notes"),
    });
    expect(response.status).toBe(409);
  });

  it("still answers 500 for any other failure", async () => {
    quietly();
    withVariant("other-failure");
    faults.rename = () => Object.assign(new Error("EIO"), { code: "EIO" });
    const response = await variantRoute.DELETE(
      variantContext("other-failure", "a.html"),
    );
    expect(response.status).toBe(500);
  });
});

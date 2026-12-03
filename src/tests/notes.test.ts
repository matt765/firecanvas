import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  pageData,
  PROJECT_FILE,
  projectMeta,
  readProjectFile,
  useTempProjects,
  watcherCaughtUp,
  writePageData,
  writeVariant,
} from "./helpers";

type NotesRoute = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

interface StoredNote {
  id: string;
  file: string;
  x: number;
  y: number;
  width: number;
  text: string;
  anchor: { selector: string; text: string } | null;
  done: boolean;
  createdAt: string;
}

let dir!: string;
let cleanup!: () => Promise<void>;
let notes!: {
  GET: NotesRoute;
  POST: NotesRoute;
  PATCH: NotesRoute;
  DELETE: NotesRoute;
};
let renameVariantRoute!: NotesRoute;
let subscribe!: (listener: (slug: string | null) => void) => () => void;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  notes =
    (await import("@/pages/api/projects/[slug]/notes")) as unknown as typeof notes;
  renameVariantRoute = (await import("@/pages/api/variants/[slug]"))
    .PATCH as unknown as NotesRoute;
  subscribe = (await import("@/utils/watcher")).subscribe;
});

afterAll(() => cleanup());

const context = (
  slug: string,
  options: {
    query?: Record<string, string>;
    method?: string;
    body?: unknown;
  } = {},
) => {
  const url = new URL(`http://localhost/api/projects/${slug}/notes`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }
  const request = new Request(url, {
    method: options.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { params: { slug }, request, url };
};

const setup = (slug: string, variants: string[] = ["hero.html"]): string => {
  const project = makeProject(dir, slug, projectMeta(slug));
  for (const variant of variants) writeVariant(project, variant);
  return project;
};

const valid = {
  file: "hero.html",
  x: 412,
  y: 1380,
  width: 1440,
  text: "Make the headline shorter",
};

const create = async (
  slug: string,
  body: unknown = valid,
): Promise<StoredNote> => {
  const response = await notes.POST(context(slug, { method: "POST", body }));
  expect(response.status).toBe(201);
  return ((await response.json()) as { note: StoredNote }).note;
};

const readFile = (project: string): { version: number; notes: unknown[] } => {
  return {
    version: readProjectFile(project).version as number,
    notes: pageData(project).notes,
  };
};

describe("GET /api/projects/[slug]/notes", () => {
  it("answers an empty list when the project has no notes file", async () => {
    setup("empty");
    const response = await notes.GET(context("empty"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ notes: [] });
  });

  it("filters by variant with ?file=", async () => {
    setup("filtered", ["hero.html", "other.html"]);
    await create("filtered");
    await create("filtered", { ...valid, file: "other.html" });

    const response = await notes.GET(
      context("filtered", { query: { file: "other.html" } }),
    );
    const body = (await response.json()) as { notes: StoredNote[] };
    expect(body.notes).toHaveLength(1);
    expect(body.notes[0].file).toBe("other.html");
  });

  it("answers 400 for a bad slug or file and 404 for a missing project", async () => {
    expect((await notes.GET(context("Bad/slug"))).status).toBe(400);
    setup("guarded");
    expect(
      (
        await notes.GET(
          context("guarded", { query: { file: "_project.json" } }),
        )
      ).status,
    ).toBe(400);
    expect((await notes.GET(context("nowhere"))).status).toBe(404);
  });

  it("answers 500 to a read and 409 to a change, and leaves the file alone, when it is not valid JSON", async () => {
    const project = setup("broken");
    writeFileSync(path.join(project, PROJECT_FILE), "{ not json", "utf8");

    expect((await notes.GET(context("broken"))).status).toBe(500);
    const response = await notes.POST(
      context("broken", { method: "POST", body: valid }),
    );
    expect(response.status).toBe(409);
    expect(readFileSync(path.join(project, PROJECT_FILE), "utf8")).toBe(
      "{ not json",
    );
  });
});

describe("POST /api/projects/[slug]/notes", () => {
  it("creates a note in the agreed format", async () => {
    const project = setup("created");
    const note = await create("created", {
      ...valid,
      x: 412.4,
      anchor: { selector: "section.hero > h1", text: "x".repeat(200) },
    });

    expect(note).toMatchObject({
      file: "hero.html",
      x: 412,
      y: 1380,
      width: 1440,
      text: "Make the headline shorter",
      done: false,
    });
    expect(note.id).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(note.createdAt))).toBe(false);
    expect(note.anchor?.text).toHaveLength(120);

    const stored = readFile(project);
    expect(stored.version).toBe(1);
    expect(stored.notes).toEqual([note]);
  });

  it("stores a missing anchor as null and gives every note its own id", async () => {
    setup("ids");
    const first = await create("ids");
    const second = await create("ids");
    expect(first.anchor).toBeNull();
    expect(first.id).not.toBe(second.id);
  });

  it("keeps every note when several are created at once", async () => {
    const project = setup("parallel");
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        create("parallel", { ...valid, text: `note ${i}` }),
      ),
    );
    expect(readFile(project).notes).toHaveLength(10);
  });

  it("rejects bodies that do not describe a note", async () => {
    setup("rejects");
    const bad = [
      null,
      { ...valid, file: "../hero.html" },
      { ...valid, file: "_project.json" },
      { ...valid, x: "12" },
      { ...valid, y: Number.NaN },
      { ...valid, width: 0 },
      { ...valid, text: "   " },
      { ...valid, text: "x".repeat(5001) },
      { ...valid, anchor: { selector: "", text: "a" } },
      { ...valid, anchor: "h1" },
    ];
    for (const body of bad) {
      const response = await notes.POST(
        context("rejects", { method: "POST", body }),
      );
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("answers 404 for a missing project or variant", async () => {
    setup("lonely");
    const missingVariant = await notes.POST(
      context("lonely", {
        method: "POST",
        body: { ...valid, file: "gone.html" },
      }),
    );
    expect(missingVariant.status).toBe(404);
    const missingProject = await notes.POST(
      context("ghost-town", { method: "POST", body: valid }),
    );
    expect(missingProject.status).toBe(404);
  });
});

describe("PATCH /api/projects/[slug]/notes", () => {
  it("changes text, position and done, and nothing else", async () => {
    setup("patched");
    const note = await create("patched");

    const response = await notes.PATCH(
      context("patched", {
        method: "PATCH",
        query: { id: note.id },
        body: {
          text: "Edited",
          x: 10,
          y: 20.6,
          done: true,
          width: 1,
          file: "x.html",
        },
      }),
    );
    expect(response.status).toBe(200);
    const { note: updated } = (await response.json()) as { note: StoredNote };
    expect(updated).toEqual({
      ...note,
      text: "Edited",
      x: 10,
      y: 21,
      done: true,
    });
  });

  it("answers 400 for a bad body or missing id and 404 for an unknown id", async () => {
    setup("patch-errors");
    const note = await create("patch-errors");

    const bad = [{}, { done: "yes" }, { x: null }, { text: "" }];
    for (const body of bad) {
      const response = await notes.PATCH(
        context("patch-errors", {
          method: "PATCH",
          query: { id: note.id },
          body,
        }),
      );
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
    expect(
      (
        await notes.PATCH(
          context("patch-errors", { method: "PATCH", body: { done: true } }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await notes.PATCH(
          context("patch-errors", {
            method: "PATCH",
            query: { id: "unknown" },
            body: { done: true },
          }),
        )
      ).status,
    ).toBe(404);
  });
});

describe("DELETE /api/projects/[slug]/notes", () => {
  it("removes only the note asked for", async () => {
    const project = setup("deleted");
    const gone = await create("deleted");
    const kept = await create("deleted");

    const response = await notes.DELETE(
      context("deleted", { method: "DELETE", query: { id: gone.id } }),
    );
    expect(response.status).toBe(204);
    expect(readFile(project).notes).toEqual([kept]);

    const again = await notes.DELETE(
      context("deleted", { method: "DELETE", query: { id: gone.id } }),
    );
    expect(again.status).toBe(404);
  });

  it("keeps entries it cannot read when it rewrites the file", async () => {
    const project = setup("foreign");
    const foreign = { id: "odd", note: "written by hand" };
    writePageData(project, "", { notes: [foreign] });
    const note = await create("foreign");
    await notes.DELETE(
      context("foreign", { method: "DELETE", query: { id: note.id } }),
    );
    expect(readFile(project).notes).toEqual([foreign]);
  });
});

describe("variant rename", () => {
  it("moves the variant's notes to its new name", async () => {
    const project = setup("renamed", ["hero.html", "other.html"]);
    await create("renamed");
    const other = await create("renamed", { ...valid, file: "other.html" });

    const url = new URL("http://localhost/api/variants/renamed?file=hero.html");
    const response = await renameVariantRoute({
      params: { slug: "renamed" },
      request: new Request(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Landing" }),
      }),
      url,
    });
    expect(response.status).toBe(200);

    const stored = readFile(project).notes as StoredNote[];
    expect(stored.map((note) => note.file)).toEqual([
      "landing.html",
      "other.html",
    ]);
    expect(stored[1]).toEqual(other);
  });

  it("does not create a notes file when the variant had none", async () => {
    const project = setup("no-notes");
    const url = new URL(
      "http://localhost/api/variants/no-notes?file=hero.html",
    );
    await renameVariantRoute({
      params: { slug: "no-notes" },
      request: new Request(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Landing" }),
      }),
      url,
    });
    expect(pageData(project).notes).toEqual([]);
  });
});

describe("watcher", () => {
  it("does not report the server's own writes to the notes file", async () => {
    setup("quiet");
    const witness = makeProject(
      dir,
      "quiet-witness",
      projectMeta("quiet-witness"),
    );
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(witness, events);
      events.length = 0;
      await create("quiet");
      await watcherCaughtUp(witness, events);
      expect(events).not.toContain("quiet");
    } finally {
      stop();
    }
  });
});

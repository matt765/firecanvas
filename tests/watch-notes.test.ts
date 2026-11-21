import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  waitFor,
  writeVariant,
} from "./helpers";

type WatchRoute = (context: {
  request: Request;
  url: URL;
}) => Promise<Response>;

interface ServerEvent {
  event: string;
  data: Record<string, unknown>;
}

let dir!: string;
let cleanup!: () => Promise<void>;
let watchRoute!: WatchRoute;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  makeProject(dir, "witness", projectMeta("witness"));
  watchRoute = (await import("@/pages/api/watch")).GET as unknown as WatchRoute;
});

afterAll(() => cleanup());

/**
 * Opens the stream and keeps parsing its events until `close` is called. The
 * route subscribes right after its first `state`, so a write made once that
 * event is in cannot be missed, however long the snapshot took.
 */
const connect = async (slug?: string, page?: string) => {
  const url = new URL("http://localhost/api/watch");
  if (slug) url.searchParams.set("slug", slug);
  if (page) url.searchParams.set("page", page);
  const abort = new AbortController();
  const response = await watchRoute({
    request: new Request(url, { signal: abort.signal }),
    url,
  });
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const events: ServerEvent[] = [];
  let buffer = "";

  const pump = (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true });
        let end = buffer.indexOf("\n\n");
        while (end !== -1) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const event = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (event && data) events.push({ event, data: JSON.parse(data) });
          end = buffer.indexOf("\n\n");
        }
      }
    } catch (error) {
      console.error("Stream closed with an error:", error);
    }
  })();

  const close = async () => {
    abort.abort();
    await reader.cancel().catch((error: unknown) => {
      console.error("Could not cancel the stream:", error);
    });
    await pump;
  };
  if (!(await waitFor(() => events.some((item) => item.event === "state")))) {
    await close();
    throw new Error("The stream never sent its first state");
  }
  return { events, close };
};

let markers = 0;

/** Ends on a real event from another project rather than on a fixed delay. */
const settle = async () => {
  const stream = await connect("witness");
  try {
    const states = () =>
      stream.events.filter((item) => item.event === "state").length;
    const before = states();
    writeVariant(path.join(dir, "witness"), `marker-${++markers}.html`);
    expect(await waitFor(() => states() > before)).toBe(true);
  } finally {
    await stream.close();
  }
};

const note = {
  id: "n1",
  file: "hero.html",
  x: 10,
  y: 20,
  width: 1440,
  text: "Shorter headline",
  anchor: null,
  done: true,
  createdAt: "2026-09-29T10:00:00.000Z",
};

describe("GET /api/watch notes event", () => {
  it("sends the notes of the project when an agent edits the file", async () => {
    const project = makeProject(dir, "live", projectMeta("live"));
    writeVariant(project, "hero.html");
    const stream = await connect("live");

    try {
      const statesBefore = stream.events.filter(
        (item) => item.event === "state",
      ).length;
      writeFileSync(
        path.join(project, "_notes.json"),
        JSON.stringify({ version: 1, notes: [note] }),
        "utf8",
      );
      expect(
        await waitFor(() =>
          stream.events.some((item) => item.event === "notes"),
        ),
      ).toBe(true);
      const sent = stream.events.find((item) => item.event === "notes");
      expect(sent?.data).toEqual({ slug: "live", notes: [note] });
      await settle();
      expect(
        stream.events.filter((item) => item.event === "state").length,
      ).toBe(statesBefore);
    } finally {
      await stream.close();
    }
  });

  it("sends an error instead of notes when the file is broken", async () => {
    const project = makeProject(dir, "broken", projectMeta("broken"));
    const stream = await connect("broken");

    try {
      writeFileSync(path.join(project, "_notes.json"), "{ not json", "utf8");
      expect(
        await waitFor(() =>
          stream.events.some((item) => item.event === "notes"),
        ),
      ).toBe(true);
      const sent = stream.events.find((item) => item.event === "notes");
      expect(sent?.data.slug).toBe("broken");
      expect(typeof sent?.data.error).toBe("string");
      expect(sent?.data.notes).toBeUndefined();
    } finally {
      await stream.close();
    }
  });

  it("does not send notes of another project or to the home page", async () => {
    const other = makeProject(dir, "other", projectMeta("other"));
    const mine = makeProject(dir, "mine", projectMeta("mine"));
    const scoped = await connect("mine");
    const home = await connect();
    const notesFile = JSON.stringify({ version: 1, notes: [] });

    try {
      writeFileSync(path.join(other, "_notes.json"), notesFile, "utf8");
      /** The project's own change arrives last, so silence is not just slowness. */
      await settle();
      writeFileSync(path.join(mine, "_notes.json"), notesFile, "utf8");
      expect(
        await waitFor(() =>
          scoped.events.some((item) => item.event === "notes"),
        ),
      ).toBe(true);
      const sent = scoped.events.filter((item) => item.event === "notes");
      expect(sent.every((item) => item.data.slug === "mine")).toBe(true);
      expect(home.events.some((item) => item.event === "notes")).toBe(false);
    } finally {
      await scoped.close();
      await home.close();
    }
  });
});

describe("GET /api/watch on a page", () => {
  const pages = {
    enabled: true,
    rootName: "Home",
    list: [{ dir: "pricing", name: "Pricing" }],
  };

  it("sends the page's variants and the project's pages", async () => {
    const project = makeProject(dir, "paged", projectMeta("paged", { pages }));
    writeVariant(project, "home.html");
    writeVariant(path.join(project, "pricing"), "cards.html");
    const stream = await connect("paged", "pricing");

    try {
      expect(
        await waitFor(() => stream.events.some((e) => e.event === "state")),
      ).toBe(true);
      const state = stream.events.find((e) => e.event === "state");
      expect(state?.data.page).toBe("pricing");
      expect(state?.data.pages).toEqual(pages);
      expect(
        (state?.data.variants as { file: string }[]).map((v) => v.file),
      ).toEqual(["cards.html"]);
    } finally {
      await stream.close();
    }
  });

  it("sends the project's layout, so open tabs can follow a switch", async () => {
    const project = makeProject(
      dir,
      "switching",
      projectMeta("switching", { layout: "single" }),
    );
    writeVariant(project, "home.html");
    const stream = await connect("switching");

    try {
      writeFileSync(
        path.join(project, "_meta.json"),
        JSON.stringify(projectMeta("switching", { layout: "canvas" })),
        "utf8",
      );
      expect(
        await waitFor(() =>
          stream.events.some(
            (e) => e.event === "state" && e.data.layout === "canvas",
          ),
        ),
      ).toBe(true);
      expect(stream.events[0].data.layout).toBe("single");
    } finally {
      await stream.close();
    }
  });

  it("sends a page's notes with the page, and only to that page", async () => {
    const project = makeProject(
      dir,
      "paged-notes",
      projectMeta("paged-notes", { pages }),
    );
    writeVariant(path.join(project, "pricing"), "cards.html");
    const onPage = await connect("paged-notes", "pricing");
    const onRoot = await connect("paged-notes");

    try {
      writeFileSync(
        path.join(project, "pricing", "_notes.json"),
        JSON.stringify({
          version: 1,
          notes: [{ ...note, file: "cards.html" }],
        }),
        "utf8",
      );
      expect(
        await waitFor(() => onPage.events.some((e) => e.event === "notes")),
      ).toBe(true);
      const sent = onPage.events.find((e) => e.event === "notes");
      expect(sent?.data).toEqual({
        slug: "paged-notes",
        page: "pricing",
        notes: [{ ...note, file: "cards.html" }],
      });
      await settle();
      expect(onRoot.events.some((e) => e.event === "notes")).toBe(false);
    } finally {
      await onPage.close();
      await onRoot.close();
    }
  });

  it("sends no variants for a page that is not registered", async () => {
    makeProject(dir, "paged-off", projectMeta("paged-off"));
    const stream = await connect("paged-off", "pricing");

    try {
      expect(
        await waitFor(() => stream.events.some((e) => e.event === "state")),
      ).toBe(true);
      const state = stream.events.find((e) => e.event === "state");
      expect(state?.data.variants).toEqual([]);
      expect((state?.data.pages as { list: unknown[] }).list).toEqual([]);
    } finally {
      await stream.close();
    }
  });
});

import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  PROJECT_FILE,
  projectMeta,
  toProjectFile,
  useTempProjects,
  waitFor,
  watcherCaughtUp,
  writePageData,
  writeVariant,
} from "./helpers";

let dir!: string;
let cleanup!: () => Promise<void>;
let subscribe!: (listener: (slug: string | null) => void) => () => void;
let subscribeNotes!: (
  listener: (slug: string, page: string) => void,
) => () => void;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  makeProject(dir, "watched", projectMeta("watched"));
  ({ subscribe, subscribeNotes } = await import("@/utils/watcher"));
}, 30000);

afterAll(() => cleanup());

const caughtUp = (events: (string | null)[]) =>
  watcherCaughtUp(path.join(dir, "watched"), events);

const others = (events: (string | null)[]) =>
  events.filter((slug) => slug !== "watched");

/**
 * File-system events are timing-dependent, so every assertion waits for a
 * condition instead of a fixed delay. The point is whether the watcher fires
 * at all, never how fast. A test of silence first waits for a write to the
 * project under test itself: one watcher reports in order, so anything its
 * setup caused has arrived by then.
 */
describe("subscribeNotes", () => {
  it("reports a hand-written notes file as a notes change, not a state change", async () => {
    const project = makeProject(dir, "noted", projectMeta("noted"));
    const states: (string | null)[] = [];
    const notes: string[] = [];
    const stopState = subscribe((slug) => states.push(slug));
    const stopNotes = subscribeNotes((slug) => notes.push(slug));

    try {
      await caughtUp(states);
      states.length = 0;
      writePageData(project, "", {
        notes: [
          {
            id: "n1",
            file: "seed.html",
            x: 1,
            y: 1,
            width: 1440,
            text: "hi",
            anchor: null,
            done: false,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      });
      expect(await waitFor(() => notes.includes("noted"))).toBe(true);
      await caughtUp(states);
      expect(states).not.toContain("noted");
    } finally {
      stopNotes();
      stopState();
    }
  });

  it("does not report a variant change as a notes change", async () => {
    const states: (string | null)[] = [];
    const notes: string[] = [];
    const stopState = subscribe((slug) => states.push(slug));
    const stopNotes = subscribeNotes((slug) => notes.push(slug));

    try {
      await caughtUp(states);
      notes.length = 0;
      await caughtUp(states);
      expect(notes).not.toContain("watched");
    } finally {
      stopNotes();
      stopState();
    }
  });
});

describe("page folders", () => {
  const pagedMeta = (slug: string, dirs: string[]) =>
    projectMeta(slug, {
      pages: {
        enabled: true,
        rootName: "Home",
        list: dirs.map((page) => ({ dir: page, name: page })),
      },
    });

  it("fires for a variant saved into a registered page", async () => {
    const project = makeProject(dir, "paged", pagedMeta("paged", ["pricing"]));
    writeVariant(path.join(project, "pricing"), "seed.html");
    writeVariant(path.join(project, "assets"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      events.length = 0;
      writeVariant(path.join(project, "pricing"), "fresh.html");
      expect(await waitFor(() => events.includes("paged"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("stays quiet for a helper folder that is not a page", async () => {
    const project = makeProject(
      dir,
      "paged-helper",
      pagedMeta("paged-helper", ["pricing"]),
    );
    writeVariant(path.join(project, "pricing"), "seed.html");
    writeVariant(path.join(project, "assets"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(project, events);
      events.length = 0;
      writeFileSync(path.join(project, "assets", "seed.html"), "changed");
      await caughtUp(events);
      expect(others(events)).toEqual([]);
    } finally {
      stop();
    }
  });

  /**
   * Windows reports a file created in a page folder as a "change" of that
   * folder in the project's own watcher, so only the filter keeps this quiet.
   */
  it("stays quiet for the order the server writes into a page", async () => {
    const { setVariantOrder } = await import("@/utils/projects");
    const project = makeProject(
      dir,
      "paged-order",
      pagedMeta("paged-order", ["pricing"]),
    );
    writeVariant(path.join(project, "pricing"), "a.html");
    writeVariant(path.join(project, "pricing"), "b.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(project, events);
      events.length = 0;
      await setVariantOrder("paged-order", ["b.html", "a.html"], "pricing");
      await caughtUp(events);
      expect(others(events)).toEqual([]);
    } finally {
      stop();
    }
  });

  it("starts watching a page added to _project.json while running", async () => {
    const project = makeProject(dir, "growing", projectMeta("growing"));
    writeVariant(path.join(project, "checkout"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      writeFileSync(
        path.join(project, PROJECT_FILE),
        JSON.stringify(toProjectFile(pagedMeta("growing", ["checkout"]))),
        "utf8",
      );
      expect(await waitFor(() => events.includes("growing"))).toBe(true);
      await caughtUp(events);
      events.length = 0;
      writeFileSync(
        path.join(project, "checkout", "seed.html"),
        "<p>changed</p>",
        "utf8",
      );
      expect(await waitFor(() => events.includes("growing"))).toBe(true);
    } finally {
      stop();
    }
  });

  /**
   * On Windows a watched page folder makes renaming its project fail with
   * EPERM, which is why a rename pauses the project first.
   */
  it("lets a watched project with pages be renamed while paused", async () => {
    const { renameProject } = await import("@/utils/projects");
    const { pauseProject } = await import("@/utils/watcher");
    const project = makeProject(dir, "moving", pagedMeta("moving", ["about"]));
    writeVariant(path.join(project, "about"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      const resume = pauseProject("moving");
      try {
        const meta = await renameProject("moving", "Moved");
        expect(meta?.slug).toBe("moved");
      } finally {
        resume();
      }

      await caughtUp(events);
      events.length = 0;
      writeVariant(path.join(dir, "moved", "about"), "fresh.html");
      expect(await waitFor(() => events.includes("moved"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("deletes a watched page, reports it, and watches it when it comes back", async () => {
    const { DELETE } = await import("@/pages/api/projects/[slug]/pages");
    const { createPage } = await import("@/utils/pages");
    const project = makeProject(
      dir,
      "shrinking",
      pagedMeta("shrinking", ["about"]),
    );
    writeVariant(path.join(project, "about"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      events.length = 0;
      const url = new URL("http://localhost/api?dir=about");
      const response = await DELETE({
        params: { slug: "shrinking" },
        url,
      } as unknown as Parameters<typeof DELETE>[0]);
      expect(response.status).toBe(200);
      expect(existsSync(path.join(project, "about"))).toBe(false);
      expect(await waitFor(() => events.includes("shrinking"))).toBe(true);

      await createPage("shrinking", "About");
      await caughtUp(events);
      events.length = 0;
      writeVariant(path.join(project, "about"), "fresh.html");
      expect(await waitFor(() => events.includes("shrinking"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("reports a page's notes file with the page it belongs to", async () => {
    const project = makeProject(
      dir,
      "paged-notes",
      pagedMeta("paged-notes", ["pricing"]),
    );
    writeVariant(path.join(project, "pricing"), "seed.html");
    const notes: [string, string][] = [];
    const states: (string | null)[] = [];
    const stopNotes = subscribeNotes((slug, page) => notes.push([slug, page]));
    const stopState = subscribe((slug) => states.push(slug));

    try {
      await caughtUp(states);
      states.length = 0;
      writePageData(project, "pricing", {
        notes: [
          {
            id: "n1",
            file: "seed.html",
            x: 1,
            y: 1,
            width: 1440,
            text: "hi",
            anchor: null,
            done: false,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      });
      expect(
        await waitFor(() =>
          notes.some(
            ([slug, page]) => slug === "paged-notes" && page === "pricing",
          ),
        ),
      ).toBe(true);
      await caughtUp(states);
      expect(states).not.toContain("paged-notes");
    } finally {
      stopState();
      stopNotes();
    }
  });
});

describe("the picture cache", () => {
  it("stays quiet for pictures and browser files written into it", async () => {
    const thumbs = path.join(dir, "_thumbs");
    const picture = path.join(thumbs, "watched-0123abcd.png");
    mkdirSync(path.join(thumbs, ".work"), { recursive: true });
    writeFileSync(picture, "old picture");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      events.length = 0;
      /** Windows names the folder only for a file replaced in it, not a new one. */
      writeFileSync(`${picture}.tmp`, "picture");
      renameSync(`${picture}.tmp`, picture);
      writeFileSync(path.join(thumbs, ".work", "profile.tmp"), "profile");
      await caughtUp(events);
      expect(others(events)).toEqual([]);
    } finally {
      stop();
    }
  });
});

describe("the trash", () => {
  it("stays quiet for projects and files put into it", async () => {
    const trash = path.join(dir, "_trash");
    const old = path.join(trash, "2026-11-26-143205-gone");
    makeProject(old, "gone", projectMeta("gone"));
    const loose = path.join(trash, "loose.html");
    writeFileSync(loose, "old");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      events.length = 0;
      const next = path.join(trash, "2026-11-26-143206-gone-2");
      makeProject(next, "gone", projectMeta("gone"));
      writeVariant(path.join(next, "gone"), "a.html");
      /** Windows names the folder only for a file replaced in it, not a new one. */
      writeFileSync(`${loose}.tmp`, "loose");
      renameSync(`${loose}.tmp`, loose);
      writeVariant(path.join(old, "gone"), "b.html");
      await caughtUp(events);
      expect(others(events)).toEqual([]);
    } finally {
      stop();
    }
  });
});

describe("a single view with pages", () => {
  it("watches its pages as well as the root one", async () => {
    const project = makeProject(
      dir,
      "single-view",
      projectMeta("single-view", {
        layout: "single",
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(path.join(project, "pricing"), "seed.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await caughtUp(events);
      events.length = 0;
      writeFileSync(path.join(project, "pricing", "seed.html"), "changed");
      expect(await waitFor(() => events.includes("single-view"))).toBe(true);

      events.length = 0;
      writeVariant(project, "home.html");
      expect(await waitFor(() => events.includes("single-view"))).toBe(true);
    } finally {
      stop();
    }
  });
});

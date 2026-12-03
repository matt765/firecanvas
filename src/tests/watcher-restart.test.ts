import { EventEmitter } from "node:events";
import { mkdirSync, renameSync } from "node:fs";
import { rename } from "node:fs/promises";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { makeProject, projectMeta, useTempProjects, waitFor } from "./helpers";

/**
 * A watcher that can be told to fail. Windows reports a removed watched folder
 * as EPERM on some Node versions only, so the error is raised by hand here.
 * Otherwise it behaves like `fs.watch` on Linux and macOS: a watched folder
 * that is removed raises no error, and the watcher stays on the old folder.
 */
class FakeWatcher extends EventEmitter {
  closed = false;
  constructor(readonly folder: string) {
    super();
  }
  close(): void {
    this.closed = true;
  }
}

const created: FakeWatcher[] = [];

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    watch: (
      folder: string,
      listener?: (event: string, name: string | null) => void,
    ) => {
      const watcher = new FakeWatcher(path.resolve(folder));
      if (listener) watcher.on("change", listener);
      created.push(watcher);
      return watcher;
    },
  };
});

let dir!: string;
let cleanup!: () => Promise<void>;
let subscribe!: (listener: (slug: string | null) => void) => () => void;

const watcherOf = (folder: string) =>
  created.filter((w) => w.folder === path.resolve(folder) && !w.closed).at(-1);

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  makeProject(dir, "kept", projectMeta("kept"));
  ({ subscribe } = await import("@/utils/watcher"));
}, 30000);

afterAll(() => cleanup());

describe("a watcher that fails", () => {
  it("drops a failed project watcher and reports the project", async () => {
    const failures = vi.spyOn(console, "error").mockImplementation(() => {});
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      const project = watcherOf(path.join(dir, "kept"));
      expect(project).toBeDefined();

      project?.emit(
        "error",
        Object.assign(new Error("gone"), { code: "EPERM" }),
      );

      expect(project?.closed).toBe(true);
      expect(failures).toHaveBeenCalled();
      expect(await waitFor(() => events.includes("kept"))).toBe(true);
    } finally {
      stop();
      failures.mockRestore();
    }
  });

  it("restarts every watcher after the projects folder failed", async () => {
    const failures = vi.spyOn(console, "error").mockImplementation(() => {});
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      const root = watcherOf(dir);
      const project = watcherOf(path.join(dir, "kept"));
      expect(root).toBeDefined();

      root?.emit("error", Object.assign(new Error("gone"), { code: "EPERM" }));

      expect(root?.closed).toBe(true);
      expect(project?.closed).toBe(true);
      expect(await waitFor(() => events.includes(null))).toBe(true);

      const again = watcherOf(dir);
      expect(again).toBeDefined();
      expect(again).not.toBe(root);
      expect(watcherOf(path.join(dir, "kept"))).toBeDefined();
    } finally {
      stop();
      failures.mockRestore();
    }
  });
});

describe("a projects folder that is removed", () => {
  it("stops on the first event after it is gone and starts again once it is back", async () => {
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));
    const away = `${dir}-away`;
    let moved = false;

    try {
      const root = watcherOf(dir);
      const project = watcherOf(path.join(dir, "kept"));
      expect(root).toBeDefined();

      await rename(dir, away);
      moved = true;
      root?.emit("change", "rename", "kept");
      root?.emit("change", "rename", "kept");

      expect(root?.closed).toBe(true);
      expect(project?.closed).toBe(true);

      await rename(away, dir);
      moved = false;
      expect(await waitFor(() => events.includes(null))).toBe(true);

      const again = watcherOf(dir);
      expect(again).toBeDefined();
      expect(again).not.toBe(root);
      expect(watcherOf(path.join(dir, "kept"))).toBeDefined();
    } finally {
      if (moved) await rename(away, dir);
      stop();
    }
  });
});

describe("a folder made again under the same name", () => {
  it("watches the new project folder and reports the project", async () => {
    const meta = projectMeta("reborn");
    const project = makeProject(dir, "reborn", meta);
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      const old = watcherOf(project);
      expect(old).toBeDefined();

      renameSync(project, path.join(dir, "reborn-before"));
      makeProject(dir, "reborn", meta);
      watcherOf(dir)?.emit("change", "rename", "reborn");

      expect(await waitFor(() => watcherOf(project) !== old)).toBe(true);
      expect(old?.closed).toBe(true);
      expect(await waitFor(() => events.includes("reborn"))).toBe(true);

      events.length = 0;
      watcherOf(project)?.emit("change", "rename", "fresh.html");
      expect(await waitFor(() => events.includes("reborn"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("watches the new page folder", async () => {
    const project = makeProject(
      dir,
      "reborn-page",
      projectMeta("reborn-page", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    const page = path.join(project, "pricing");
    mkdirSync(page);
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      const old = watcherOf(page);
      expect(old).toBeDefined();

      renameSync(page, path.join(project, "pricing-before"));
      mkdirSync(page);
      watcherOf(project)?.emit("change", "rename", "pricing");

      expect(await waitFor(() => watcherOf(page) !== old)).toBe(true);
      expect(old?.closed).toBe(true);

      events.length = 0;
      watcherOf(page)?.emit("change", "rename", "fresh.html");
      expect(await waitFor(() => events.includes("reborn-page"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("keeps the watcher of a folder that stayed", async () => {
    const project = makeProject(dir, "stayed", projectMeta("stayed"));
    const stop = subscribe(() => {});

    try {
      const old = watcherOf(project);
      watcherOf(dir)?.emit("change", "rename", "other");
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(watcherOf(project)).toBe(old);
      expect(old?.closed).toBe(false);
    } finally {
      stop();
    }
  });
});

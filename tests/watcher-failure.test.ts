import { EventEmitter } from "node:events";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { makeProject, projectMeta, useTempProjects, waitFor } from "./helpers";

class FakeWatcher extends EventEmitter {
  close(): void {}
}

const failure = { root: true, attempts: 0 };

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    watch: (
      folder: string,
      listener?: (event: string, name: string | null) => void,
    ) => {
      if (failure.root) {
        failure.attempts += 1;
        throw Object.assign(new Error("no watchers left"), { code: "ENOSPC" });
      }
      const watcher = new FakeWatcher();
      if (listener) watcher.on("change", listener);
      return watcher;
    },
  };
});

let dir!: string;
let cleanup!: () => Promise<void>;
let subscribe!: (listener: (slug: string | null) => void) => () => void;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  makeProject(dir, "kept", projectMeta("kept"));
  ({ subscribe } = await import("@/utils/watcher"));
}, 30000);

afterAll(() => cleanup());

describe("a watcher that cannot start", () => {
  it("logs once, keeps trying one attempt at a time, and recovers", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const heard: (string | null)[] = [];
    const stop = subscribe((slug) => heard.push(slug));

    expect(await waitFor(() => failure.attempts >= 3)).toBe(true);
    const logged = errors.mock.calls.filter((call) =>
      String(call[0]).includes(path.normalize(dir)),
    );
    expect(logged.length).toBe(1);
    expect(failure.attempts).toBeGreaterThanOrEqual(2);
    expect(failure.attempts).toBeLessThanOrEqual(4);

    failure.root = false;
    expect(await waitFor(() => heard.includes(null))).toBe(true);

    stop();
    errors.mockRestore();
  });
});

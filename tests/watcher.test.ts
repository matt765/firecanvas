import { existsSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  waitFor,
  watcherCaughtUp,
  writeVariant,
} from "./helpers";

let dir!: string;
let cleanup!: () => Promise<void>;
let subscribe!: (listener: (slug: string | null) => void) => () => void;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  makeProject(dir, "watched", projectMeta("watched"));
  ({ subscribe } = await import("@/utils/watcher"));
}, 30000);

afterAll(() => cleanup());

/**
 * File-system events are timing-dependent, so every assertion waits for a
 * condition instead of a fixed delay. The point is whether the watcher fires
 * at all, never how fast.
 */
describe("subscribe", () => {
  it("fires when a variant appears in a project", async () => {
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      writeVariant(path.join(dir, "watched"), "fresh.html");
      expect(await waitFor(() => events.length > 0)).toBe(true);
    } finally {
      stop();
    }
  });

  it("fires when a variant is removed", async () => {
    const project = path.join(dir, "watched");
    writeVariant(project, "doomed.html");

    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await rm(path.join(project, "doomed.html"));
      expect(await waitFor(() => events.length > 0)).toBe(true);
    } finally {
      stop();
    }
  });

  it("notices a project folder appearing at the top level", async () => {
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      makeProject(dir, "brand-new", projectMeta("brand-new"));
      expect(await waitFor(() => events.length > 0)).toBe(true);
    } finally {
      stop();
    }
  });

  it("coalesces a burst of writes instead of firing per event", async () => {
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      const project = path.join(dir, "watched");
      for (let i = 0; i < 12; i++) {
        writeVariant(project, `burst-${i}.html`);
      }
      expect(await waitFor(() => events.length > 0)).toBe(true);
      await watcherCaughtUp(project, events);
      // 12 writes, each reported twice on Windows: anything near 24 means the
      // debounce is not doing its job.
      expect(events.length).toBeLessThan(12);
    } finally {
      stop();
    }
  });

  it("stops delivering after unsubscribe, and unsubscribing twice is safe", async () => {
    const project = path.join(dir, "watched");
    const witnessed: (string | null)[] = [];
    const stopWitness = subscribe((slug) => witnessed.push(slug));
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      writeVariant(project, "before-stop.html");
      expect(await waitFor(() => events.length > 0)).toBe(true);

      stop();
      stop();

      const seen = events.length;
      await watcherCaughtUp(project, witnessed);

      expect(events.length).toBe(seen);
    } finally {
      stopWitness();
    }
  });
});

describe("the debounce", () => {
  const pause = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  /** Waits in real time, untouched by a faked `setTimeout` or `Date`. */
  const settle = async (
    condition: () => boolean,
    timeout = 10000,
  ): Promise<boolean> => {
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) {
      if (condition()) return true;
      await sleep(10);
    }
    return condition();
  };

  it("waits for the writes to stop rather than firing from the first one", async () => {
    const project = makeProject(dir, "steady", projectMeta("steady"));
    const events: (string | null)[] = [];
    let fired = 0;
    const stop = subscribe((slug) => {
      events.push(slug);
      if (slug === "steady") fired++;
    });

    /**
     * The clock only moves when the test moves it, so a busy machine cannot
     * stretch the gap between writes. Every event re-arms the debounce through
     * `setTimeout`, which is how the test knows a write has been seen.
     */
    let armed: MockInstance<typeof setTimeout> | null = null;
    try {
      await watcherCaughtUp(path.join(dir, "watched"), events);
      fired = 0;
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const spy = vi.spyOn(globalThis, "setTimeout");
      armed = spy;
      for (let i = 0; i < 4; i++) {
        const seen = spy.mock.calls.length;
        writeVariant(project, "typing.html", { body: `<p>${i}</p>` });
        expect(await settle(() => spy.mock.calls.length > seen)).toBe(true);
        vi.advanceTimersByTime(100);
        expect(fired).toBe(0);
      }
      vi.advanceTimersByTime(150);
      expect(fired).toBe(1);
    } finally {
      armed?.mockRestore();
      vi.useRealTimers();
      stop();
    }
  });

  it("still reports a file that is written without pause", async () => {
    const project = makeProject(dir, "nonstop", projectMeta("nonstop"));
    const events: (string | null)[] = [];
    const times: number[] = [];
    const stop = subscribe((slug) => {
      events.push(slug);
      if (slug === "nonstop") times.push(Date.now());
    });

    try {
      await watcherCaughtUp(path.join(dir, "watched"), events);
      times.length = 0;
      const until = Date.now() + 2500;
      let i = 0;
      while (Date.now() < until) {
        writeVariant(project, "stream.html", { body: `<p>${i++}</p>` });
        await pause(50);
      }
      expect(times.length).toBeGreaterThan(0);
      expect(times[0]).toBeLessThan(until);
    } finally {
      stop();
    }
  });
});

describe("a watched folder that is deleted", () => {
  it("keeps the server up and keeps watching the rest", async () => {
    const { DELETE } = await import("@/pages/api/projects/[slug]");
    const project = makeProject(
      dir,
      "doomed-project",
      projectMeta("doomed-project", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "about", name: "About" }],
        },
      }),
    );
    writeVariant(project, "one.html");
    writeVariant(path.join(project, "about"), "two.html");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(path.join(dir, "watched"), events);
      const response = await (
        DELETE as unknown as (context: {
          params: Record<string, string | undefined>;
        }) => Promise<Response>
      )({ params: { slug: "doomed-project" } });
      expect(response.status).toBe(204);
      expect(existsSync(project)).toBe(false);

      await watcherCaughtUp(path.join(dir, "watched"), events);
    } finally {
      stop();
    }
  });
});

describe("the variant order", () => {
  it("reports an _order.json rewritten by hand or by an agent", async () => {
    const { listVariants } = await import("@/utils/projects");
    const project = makeProject(dir, "reordered", projectMeta("reordered"));
    writeVariant(project, "a.html");
    writeVariant(project, "b.html");
    await listVariants("reordered");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(path.join(dir, "watched"), events);
      events.length = 0;
      writeFileSync(
        path.join(project, "_order.json"),
        JSON.stringify(["b.html", "a.html"]),
        "utf8",
      );
      expect(await waitFor(() => events.includes("reordered"))).toBe(true);
    } finally {
      stop();
    }
  });

  it("stays quiet for the order the server writes itself", async () => {
    const { setVariantOrder } = await import("@/utils/projects");
    const events: (string | null)[] = [];
    const stop = subscribe((slug) => events.push(slug));

    try {
      await watcherCaughtUp(path.join(dir, "watched"), events);
      events.length = 0;
      await setVariantOrder("reordered", ["a.html", "b.html"]);
      await watcherCaughtUp(path.join(dir, "watched"), events);
      expect(events).not.toContain("reordered");
    } finally {
      stop();
    }
  });
});

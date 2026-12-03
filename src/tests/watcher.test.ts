import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  waitFor,
  watcherCaughtUp,
  writePageData,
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
  it("reports an order rewritten by hand or by an agent", async () => {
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
      writePageData(project, "", { order: ["b.html", "a.html"] });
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

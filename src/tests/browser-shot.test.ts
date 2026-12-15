import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const runs = vi.hoisted(() => ({
  commandLine: [] as string[],
  captured: [] as Array<{ pageUrl: string; size: unknown; flags: string[] }>,
}));

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    existsSync: (file: string) =>
      /chrome|msedge|brave|chromium/i.test(file) || fs.existsSync(file),
  };
});

vi.mock("node:child_process", () => ({
  execFile: (
    _file: string,
    args: string[],
    _options: unknown,
    done: (error: Error | null) => void,
  ) => {
    runs.commandLine = args;
    const out = args.find((arg) => arg.startsWith("--screenshot="));
    if (out) writeFileSync(out.slice("--screenshot=".length), "picture");
    done(null);
  },
}));

vi.mock("@/utils/cdp-client", () => ({
  captureWithBrowser: async (
    _browser: string,
    flags: string[],
    pageUrl: string,
    size: unknown,
  ) => {
    runs.captured.push({ pageUrl, size, flags });
    return new Uint8Array([1, 2, 3]);
  },
}));

const load = async () => {
  const projects = mkdtempSync(path.join(os.tmpdir(), "firecanvas-shot-"));
  process.env.FIRECANVAS_PROJECTS_FOLDER = projects;
  vi.resetModules();
  const shots = await import("@/utils/browser-shot");
  return { shots, work: path.join(projects, "_thumbs", ".work") };
};

beforeEach(() => {
  runs.commandLine = [];
  runs.captured.length = 0;
});

describe("a thumbnail", () => {
  it("starts the browser with exactly this command line", async () => {
    const { shots, work } = await load();

    const bytes = await shots.shoot(
      "http://localhost/variant/a/b.html",
      393,
      852,
    );

    expect(bytes).not.toBeNull();
    expect(runs.captured).toHaveLength(0);
    const profile = path.join(work, `${process.pid}-0`);
    expect(runs.commandLine).toEqual([
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      `--user-data-dir=${profile}`,
      "--window-size=393,852",
      "--force-device-scale-factor=0.5",
      "--virtual-time-budget=5000",
      `--screenshot=${path.join(profile, "shot.png")}`,
      "http://localhost/variant/a/b.html",
    ]);
  });
});

describe("an exported picture", () => {
  it("lays the page out on the screen named in its address and keeps the full size", async () => {
    const { shots } = await load();
    const address = "http://localhost/variant/a/b.html?vw=393&vh=852";

    const bytes = await shots.shoot(address, 393, 2400, {
      scale: 1,
      queue: "export",
    });

    expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(runs.commandLine).toEqual([]);
    expect(runs.captured[0].pageUrl).toBe(address);
    expect(runs.captured[0].size).toEqual({
      width: 393,
      screen: 852,
      height: 2400,
      scale: 1,
    });
    expect(runs.captured[0].flags).toContain("--headless=new");
  });

  it("does nothing once the request is gone", async () => {
    const { shots } = await load();
    const stop = new AbortController();
    stop.abort();

    const bytes = await shots.shoot("http://localhost/a?vh=900", 393, 900, {
      signal: stop.signal,
    });

    expect(bytes).toBeNull();
    expect(runs.captured).toHaveLength(0);
  });
});

describe("the temporary profiles", () => {
  it("clears what a dead run left behind and leaves everything else", async () => {
    const { shots, work } = await load();
    const dead = path.join(work, "99999999-3");
    const alive = path.join(work, `${process.pid}-900`);
    const foreign = path.join(work, "keep-me");
    for (const dir of [dead, alive, foreign])
      mkdirSync(dir, { recursive: true });

    await shots.shoot("http://localhost/variant/a/b.html", 1440, 810);

    expect(existsSync(dead)).toBe(false);
    expect(existsSync(alive)).toBe(true);
    expect(existsSync(foreign)).toBe(true);
  });
});

import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renameCase, writeJson } from "@/utils/project-writes";

const failure = vi.hoisted(() => ({
  rename: null as ((from: string, to: string) => Error | null) | null,
}));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      const error = failure.rename?.(from, to);
      if (error) throw error;
      return real.rename(from, to);
    },
  };
});

const coded = (code: string): Error => Object.assign(new Error(code), { code });

let dir!: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "firecanvas-writes-"));
  failure.rename = null;
});

afterEach(async () => {
  failure.rename = null;
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 200,
  });
});

describe("writeJson", () => {
  it("leaves the file as it was and no temporary file when the write fails", async () => {
    const target = path.join(dir, "_order.json");
    writeFileSync(target, '["kept.html"]\n', "utf8");
    failure.rename = () => coded("ENOSPC");

    await expect(writeJson(dir, "_order.json", ["new.html"])).rejects.toThrow(
      "ENOSPC",
    );

    expect(readFileSync(target, "utf8")).toBe('["kept.html"]\n');
    expect(readdirSync(dir)).toEqual(["_order.json"]);
  });

  it("tries a refused rename again", async () => {
    let refusals = 2;
    failure.rename = () => (refusals-- > 0 ? coded("EPERM") : null);

    await writeJson(dir, "_order.json", ["a.html"]);

    expect(refusals).toBeLessThan(0);
    expect(
      JSON.parse(readFileSync(path.join(dir, "_order.json"), "utf8")),
    ).toEqual(["a.html"]);
  });

  it("lets the next write through after one failed", async () => {
    failure.rename = () => coded("ENOSPC");
    await expect(writeJson(dir, "_order.json", ["a"])).rejects.toThrow();
    failure.rename = null;

    await writeJson(dir, "_order.json", ["b"]);

    expect(
      JSON.parse(readFileSync(path.join(dir, "_order.json"), "utf8")),
    ).toEqual(["b"]);
  });
});

describe("renameCase", () => {
  it("changes the name through a temporary one", async () => {
    const from = path.join(dir, "Hero.html");
    writeFileSync(from, "hero", "utf8");

    await renameCase(from, path.join(dir, "hero.html"));

    expect(readdirSync(dir)).toEqual(["hero.html"]);
  });

  it("puts the file back when the second step fails", async () => {
    const from = path.join(dir, "Hero.html");
    const to = path.join(dir, "hero.html");
    writeFileSync(from, "hero", "utf8");
    failure.rename = (_from, target) => (target === to ? coded("EPERM") : null);

    await expect(renameCase(from, to)).rejects.toThrow("EPERM");

    expect(existsSync(from)).toBe(true);
    expect(readdirSync(dir)).toEqual(["Hero.html"]);
  });
});

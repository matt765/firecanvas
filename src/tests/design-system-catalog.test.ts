import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { removeTempDir } from "./helpers";

let root!: string;
const savedDir = process.env.FIRECANVAS_PROJECTS_FOLDER;

const NAMED = `---
name: Named
colors:
  canvas: "#ffffff"
  ink: "#111111"
  primary: "#5533ff"
---
`;

const addSystem = (id: string, text: string) => {
  const dir = path.join(root, "design-systems", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "DESIGN.md"), text, "utf8");
};

/** The folders are constants of the module, and the catalog stays cached in it. */
const load = () => import("@/utils/design-systems");

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "firecanvas-styles-"));
  process.env.FIRECANVAS_PROJECTS_FOLDER = path.join(root, "projects");
  vi.resetModules();
});

afterEach(async () => {
  vi.restoreAllMocks();
  if (savedDir === undefined) delete process.env.FIRECANVAS_PROJECTS_FOLDER;
  else process.env.FIRECANVAS_PROJECTS_FOLDER = savedDir;
  await removeTempDir(root);
});

describe("the design system catalog", () => {
  it("is empty when the folder does not exist", async () => {
    const { listDesignSystems } = await load();
    expect(await listDesignSystems()).toEqual([]);
  });

  it("lists valid folders with a DESIGN.md, sorted by name", async () => {
    addSystem("zeta", "# Alpha Style\n\nA style.\n");
    addSystem("alpha", "# Zeta Style\n\nA style.\n");
    addSystem("Not-Valid", "# Skipped\n");
    mkdirSync(path.join(root, "design-systems", "no-document"));
    writeFileSync(path.join(root, "design-systems", "stray.md"), "x", "utf8");

    const { listDesignSystems } = await load();
    const list = await listDesignSystems();

    expect(list.map((entry) => entry.id)).toEqual(["zeta", "alpha"]);
  });

  it("leaves out a file over the size limit", async () => {
    addSystem("huge", "# Huge\n" + "x".repeat(1024 * 1024 + 1));
    addSystem("small", NAMED);

    const { listDesignSystems } = await load();
    expect((await listDesignSystems()).map((entry) => entry.id)).toEqual([
      "small",
    ]);
  });

  it("reads the folder once per run", async () => {
    addSystem("one", NAMED);
    const { listDesignSystems } = await load();
    await listDesignSystems();

    addSystem("two", NAMED);

    expect(await listDesignSystems()).toHaveLength(1);
  });

  it("skips an entry whose DESIGN.md is not a file and keeps the rest", async () => {
    addSystem("good", NAMED);
    mkdirSync(path.join(root, "design-systems", "broken", "DESIGN.md"), {
      recursive: true,
    });

    const { listDesignSystems } = await load();
    const list = await listDesignSystems();

    expect(list.map((entry) => entry.id)).toEqual(["good"]);
  });

  it("answers an empty list when the catalog cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    writeFileSync(path.join(root, "design-systems"), "a file", "utf8");

    const { listDesignSystems } = await load();

    expect(await listDesignSystems()).toEqual([]);
    expect(error).toHaveBeenCalledOnce();
  });
});

describe("a design system id", () => {
  it("accepts only a lowercase slug", async () => {
    const { isValidDesignSystemId } = await load();
    expect(isValidDesignSystemId("my-style-2")).toBe(true);
    expect(isValidDesignSystemId("-style")).toBe(false);
    expect(isValidDesignSystemId("Style")).toBe(false);
    expect(isValidDesignSystemId("../style")).toBe(false);
    expect(isValidDesignSystemId("linear.app")).toBe(false);
    expect(isValidDesignSystemId("a".repeat(65))).toBe(false);
  });

  it("exists only when the catalog has it", async () => {
    addSystem("one", NAMED);
    const { designSystemExists } = await load();
    expect(await designSystemExists("one")).toBe(true);
    expect(await designSystemExists("two")).toBe(false);
    expect(await designSystemExists("../one")).toBe(false);
  });
});

describe("a copy of a catalog file", () => {
  it("is recognised only byte for byte", async () => {
    addSystem("one", NAMED);
    const { matchCatalogCopy } = await load();
    const bytes = readFileSync(
      path.join(root, "design-systems", "one", "DESIGN.md"),
    );

    expect(await matchCatalogCopy(bytes)).toBe("one");
    expect(
      await matchCatalogCopy(Buffer.from(NAMED.replace(/\n/g, "\r\n"))),
    ).toBeNull();
    expect(await matchCatalogCopy(Buffer.from(NAMED + " "))).toBeNull();
  });
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { removeTempDir } from "./helpers";

const dirs: string[] = [];

const loadWith = async (contents: string) => {
  const dir = mkdtempSync(path.join(tmpdir(), "firecanvas-validation-"));
  dirs.push(dir);
  writeFileSync(path.join(dir, "firecanvas.config.json"), contents, "utf8");
  vi.resetModules();
  process.env.FIRECANVAS_ROOT_FOLDER = dir;
  return await import("@/utils/load-config");
};

const warned = (spy: { mock: { calls: unknown[][] } }): string =>
  spy.mock.calls.map((call) => String(call[0])).join("\n");

let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  error = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(async () => {
  vi.restoreAllMocks();
  delete process.env.FIRECANVAS_ROOT_FOLDER;
  await Promise.all(dirs.splice(0).map(removeTempDir));
});

describe("values of the wrong shape", () => {
  it.each(["web", "mobile"])("keeps the default for %s: null", async (key) => {
    const { config } = await loadWith(
      JSON.stringify({ variants: { [key]: null } }),
    );

    expect(config.variants.web).toEqual({ width: 1440, height: 2200 });
    expect(config.variants.mobile).toEqual({ width: 393, height: 852 });
    expect(warned(warn)).toContain(`variants.${key}`);
  });

  it("keeps the default for a size that is not an object", async () => {
    const { config } = await loadWith(
      JSON.stringify({ variants: { web: "wide", mobile: [393, 852] } }),
    );

    expect(config.variants.web).toEqual({ width: 1440, height: 2200 });
    expect(config.variants.mobile).toEqual({ width: 393, height: 852 });
    expect(warned(warn)).toContain("variants.web");
    expect(warned(warn)).toContain("variants.mobile");
  });

  it("replaces only the bad number and keeps the good one", async () => {
    const { config } = await loadWith(
      JSON.stringify({
        variants: { web: { width: -5, height: 930 } },
        canvas: { referenceWidth: "wide", referenceHeight: 720 },
      }),
    );

    expect(config.variants.web).toEqual({ width: 1440, height: 930 });
    expect(config.canvas).toEqual({
      referenceWidth: 1440,
      referenceHeight: 720,
      allVariantsAlwaysLoaded: false,
    });
    expect(warned(warn)).toContain("variants.web.width");
    expect(warned(warn)).toContain("canvas.referenceWidth");
  });

  it("keeps the default for a canvas that is not an object", async () => {
    const { config } = await loadWith(JSON.stringify({ canvas: "big" }));

    expect(config.canvas).toEqual({
      referenceWidth: 1440,
      referenceHeight: 900,
      allVariantsAlwaysLoaded: false,
    });
    expect(warned(warn)).toContain("canvas");
  });

  it("keeps the default for an unknown layout", async () => {
    const { config } = await loadWith(
      JSON.stringify({ newProject: { layout: "grid" } }),
    );

    expect(config.newProject.layout).toBe("canvas");
    expect(warned(warn)).toContain("newProject.layout");
  });

  it("keeps the default for generateWithChromium written as text", async () => {
    const { config } = await loadWith(
      JSON.stringify({ thumbnails: { generateWithChromium: "false" } }),
    );

    expect(config.thumbnails.generateWithChromium).toBe(true);
    expect(warned(warn)).toContain("thumbnails.generateWithChromium");
  });

  it("keeps the good settings next to a bad one", async () => {
    const { config } = await loadWith(
      JSON.stringify({
        newProject: { layout: "single" },
        variants: {
          web: null,
          mobile: { width: 400, height: 800 },
          presets: { phone: [390, 844] },
        },
        thumbnails: { generateWithChromium: false },
      }),
    );

    expect(config.newProject.layout).toBe("single");
    expect(config.variants.mobile).toEqual({ width: 400, height: 800 });
    expect(Object.keys(config.variants.presets)).toEqual(["phone"]);
    expect(config.thumbnails.generateWithChromium).toBe(false);
  });

  it("lets the variant listing work after a bad size", async () => {
    await loadWith(JSON.stringify({ variants: { web: null, mobile: null } }));
    const { defaultViewport } = await import("@/utils/project-variants");

    expect(defaultViewport("web")).toEqual({ width: 1440, height: 2200 });
    expect(defaultViewport("mobile")).toEqual({ width: 393, height: 852 });
  });
});

describe("a valid file", () => {
  it("takes every value as it is and warns about nothing", async () => {
    const { config } = await loadWith(
      JSON.stringify({
        newProject: { layout: "single" },
        canvas: { referenceWidth: 1280, referenceHeight: 720 },
        variants: {
          web: { width: 1200, height: 1800 },
          mobile: { width: 360, height: 640 },
        },
        thumbnails: { generateWithChromium: false },
      }),
    );

    expect(config.newProject.layout).toBe("single");
    expect(config.canvas).toEqual({
      referenceWidth: 1280,
      referenceHeight: 720,
      allVariantsAlwaysLoaded: false,
    });
    expect(config.variants.web).toEqual({ width: 1200, height: 1800 });
    expect(config.variants.mobile).toEqual({ width: 360, height: 640 });
    expect(config.thumbnails.generateWithChromium).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not warn about what the file leaves out", async () => {
    const { config } = await loadWith(
      JSON.stringify({ canvas: { referenceWidth: 1280 }, variants: {} }),
    );

    expect(config.canvas).toEqual({
      referenceWidth: 1280,
      referenceHeight: 900,
      allVariantsAlwaysLoaded: false,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not warn about the shipped file", async () => {
    vi.resetModules();
    process.env.FIRECANVAS_ROOT_FOLDER = process.cwd();
    await import("@/utils/load-config");

    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("reads a file that starts with a byte order mark", async () => {
    const { config } = await loadWith(
      `\uFEFF${JSON.stringify({ canvas: { referenceWidth: 1280 } })}`,
    );

    expect(config.canvas.referenceWidth).toBe(1280);
    expect(error).not.toHaveBeenCalled();
  });
});

describe("settingsDrawerDefaultValues", () => {
  const BUILT_IN = {
    theme: "dark",
    backgroundPattern: "default",
    showPatternOnHomepage: false,
    alternativeFont: false,
    homepagePagination: false,
    homepageCardsPerRow: 4,
    variantsPerRow: 8,
  };

  it("keeps the built-in values when the file leaves the section out", async () => {
    const { config } = await loadWith(JSON.stringify({}));

    expect(config.settingsDrawerDefaultValues).toEqual(BUILT_IN);
    expect(warn).not.toHaveBeenCalled();
  });

  it("takes every valid value as it is", async () => {
    const values = {
      theme: "system",
      backgroundPattern: "grid",
      showPatternOnHomepage: true,
      alternativeFont: true,
      homepagePagination: true,
      homepageCardsPerRow: 3,
      variantsPerRow: 12,
    };
    const { config } = await loadWith(
      JSON.stringify({ settingsDrawerDefaultValues: values }),
    );

    expect(config.settingsDrawerDefaultValues).toEqual(values);
    expect(warn).not.toHaveBeenCalled();
  });

  it("replaces only the bad values and warns about each", async () => {
    const { config } = await loadWith(
      JSON.stringify({
        settingsDrawerDefaultValues: {
          theme: "blue",
          backgroundPattern: "none",
          homepagePagination: "true",
          homepageCardsPerRow: 6,
          variantsPerRow: 13,
        },
      }),
    );

    expect(config.settingsDrawerDefaultValues).toEqual({
      ...BUILT_IN,
      backgroundPattern: "none",
    });
    for (const key of [
      "theme",
      "homepagePagination",
      "homepageCardsPerRow",
      "variantsPerRow",
    ]) {
      expect(warned(warn)).toContain(`settingsDrawerDefaultValues.${key}`);
    }
  });
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { removeTempDir } from "./helpers";

const dirs: string[] = [];

/** A directory standing in for an install, so the loader has a file to read. */
const appDir = (contents?: string): string => {
  const dir = mkdtempSync(path.join(tmpdir(), "firecanvas-config-"));
  dirs.push(dir);
  if (contents !== undefined) {
    writeFileSync(path.join(dir, "firecanvas.config.json"), contents, "utf8");
  }
  return dir;
};

const loadFrom = async (dir: string) => {
  vi.resetModules();
  process.env.FIRECANVAS_ROOT_FOLDER = dir;
  return await import("@/utils/load-config");
};

afterEach(async () => {
  delete process.env.FIRECANVAS_ROOT_FOLDER;
  await Promise.all(dirs.splice(0).map(removeTempDir));
});

describe("reading the config file", () => {
  it("falls back to defaults when there is no file", async () => {
    const { config } = await loadFrom(appDir());

    expect(config.thumbnails.generateWithChromium).toBe(true);
    expect(config.canvas.referenceWidth).toBe(1440);
    expect(config.newProject.layout).toBe("canvas");
  });

  it("falls back to defaults when the file is not valid JSON", async () => {
    const { config } = await loadFrom(appDir("{ this is not json"));

    expect(config.canvas.referenceHeight).toBe(900);
    expect(config.thumbnails.generateWithChromium).toBe(true);
  });

  it("takes the settings the file carries", async () => {
    const { config } = await loadFrom(
      appDir(
        JSON.stringify({
          canvas: { referenceWidth: 1280, referenceHeight: 720 },
          thumbnails: { generateWithChromium: false },
        }),
      ),
    );

    expect(config.canvas.referenceWidth).toBe(1280);
    expect(config.thumbnails.generateWithChromium).toBe(false);
  });

  it("keeps the default for every section the file leaves out", async () => {
    const { config } = await loadFrom(
      appDir(JSON.stringify({ thumbnails: { generateWithChromium: false } })),
    );

    expect(config.newProject.layout).toBe("canvas");
    expect(config.variants.web.width).toBe(1440);
  });

  it("ignores a section that is not an object", async () => {
    const { config } = await loadFrom(
      appDir(JSON.stringify({ canvas: "nonsense", thumbnails: null })),
    );

    expect(config.canvas.referenceWidth).toBe(1440);
    expect(config.thumbnails.generateWithChromium).toBe(true);
  });
});

describe("width presets", () => {
  it("reads the old [width, height] format", async () => {
    const { config } = await loadFrom(
      appDir(
        JSON.stringify({
          variants: { presets: { phone: [390, 844], wide: [1600] } },
        }),
      ),
    );

    expect(config.variants.presets).toEqual({
      phone: { width: 390, height: 844, label: null },
      wide: { width: 1600, height: null, label: null },
    });
  });

  it("reads the labelled format next to the old one", async () => {
    const { config } = await loadFrom(
      appDir(
        JSON.stringify({
          variants: {
            presets: {
              mobile: [393, 852],
              "iphone-15-pro": { size: [393, 852], label: " iPhone 15 Pro " },
              blank: { size: [500, 600], label: "" },
            },
          },
        }),
      ),
    );

    expect(config.variants.presets).toEqual({
      mobile: { width: 393, height: 852, label: null },
      "iphone-15-pro": { width: 393, height: 852, label: "iPhone 15 Pro" },
      blank: { width: 500, height: 600, label: null },
    });
  });

  it("drops entries it cannot read and keeps the rest", async () => {
    const { config } = await loadFrom(
      appDir(
        JSON.stringify({
          variants: {
            presets: {
              ok: [800, 600],
              text: "800x600",
              negative: [-1, 600],
              empty: { label: "No size" },
            },
          },
        }),
      ),
    );

    expect(Object.keys(config.variants.presets)).toEqual(["ok"]);
  });

  it("keeps the default presets when the file has none or a broken section", async () => {
    const missing = (
      await loadFrom(
        appDir(
          JSON.stringify({ variants: { web: { width: 1280, height: 900 } } }),
        ),
      )
    ).config;
    expect(missing.variants.web.width).toBe(1280);
    expect(missing.variants.presets.tablet).toEqual({
      width: 834,
      height: 1210,
      label: null,
    });

    const broken = (
      await loadFrom(appDir(JSON.stringify({ variants: { presets: [1, 2] } })))
    ).config;
    expect(broken.variants.presets["pixel-8"]).toEqual({
      width: 412,
      height: 915,
      label: "Pixel 8",
    });
  });

  it("ships the same presets in the file as in the defaults", async () => {
    const shipped = (await loadFrom(process.cwd())).config.variants.presets;
    const defaults = (await loadFrom(appDir())).config.variants.presets;

    expect(shipped).toEqual(defaults);
  });
});

describe("widthChoices", () => {
  it("lists every width once, named after a labelled preset", async () => {
    const { widthChoices } = await loadFrom(appDir());

    expect(
      widthChoices({
        mobile: { width: 393, height: 852, label: null },
        tablet: { width: 834, height: 1210, label: null },
        "iphone-15-pro": { width: 393, height: 852, label: "iPhone 15 Pro" },
        "ipad-pro-11": { width: 834, height: 1210, label: 'iPad Pro 11"' },
        "ipad-air": { width: 834, height: 1194, label: "iPad Air" },
        desktop: { width: 1440, height: 900, label: "Desktop" },
        custom: { width: 600, height: null, label: null },
      }),
    ).toEqual([
      { width: 393, name: "iPhone 15 Pro" },
      { width: 600, name: "custom" },
      { width: 834, name: 'iPad Pro 11"' },
      { width: 1440, name: "Desktop" },
    ]);
  });

  it("gives the default presets one entry per width", async () => {
    const { config, widthChoices } = await loadFrom(appDir());

    expect(widthChoices(config.variants.presets)).toEqual([
      { width: 390, name: "iPhone 14" },
      { width: 393, name: "iPhone 15 Pro" },
      { width: 412, name: "Pixel 8" },
      { width: 430, name: "iPhone 16 Plus" },
      { width: 834, name: 'iPad Pro 11"' },
      { width: 1024, name: 'iPad Pro 13"' },
      { width: 1280, name: "Laptop" },
      { width: 1440, name: "Desktop" },
      { width: 1920, name: "Desktop wide" },
    ]);
  });

  it("names built-in presets from an old file that carries no labels", async () => {
    const { config, widthChoices } = await loadFrom(
      appDir(
        JSON.stringify({
          variants: {
            presets: {
              mobile: [393, 852],
              tablet: [834, 1210],
              "iphone-15-pro": [393, 852],
              "ipad-pro-11": [834, 1210],
              laptop: [1280, 800],
              custom: [600, 400],
            },
          },
        }),
      ),
    );

    expect(config.variants.presets.mobile.label).toBeNull();
    expect(config.variants.presets.tablet.label).toBeNull();
    expect(widthChoices(config.variants.presets)).toEqual([
      { width: 393, name: "iPhone 15 Pro" },
      { width: 600, name: "custom" },
      { width: 834, name: 'iPad Pro 11"' },
      { width: 1280, name: "Laptop" },
    ]);
  });
});

describe("reaching for an external browser", () => {
  it("stays off, and looks for nothing, while the setting is off", async () => {
    const dir = appDir(
      JSON.stringify({ thumbnails: { generateWithChromium: false } }),
    );
    vi.resetModules();
    process.env.FIRECANVAS_ROOT_FOLDER = dir;
    const shots = await import("@/utils/browser-shot");

    expect(shots.serverShotsEnabled()).toBe(false);
  });
});

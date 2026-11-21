import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildCanvasExport, readAppearance } from "@/utils/export-canvas";
import * as exportScript from "@/utils/export-canvas-script";
import {
  DEFAULT_TILE_HEIGHT,
  EXPORT_GAP,
  EXPORT_LABEL,
  placeTiles,
  readView,
} from "@/utils/export-layout";
import type { VariantInfo } from "@/utils/projects";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type CanvasRoute = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

const variant = (
  file: string,
  overrides: Partial<VariantInfo> = {},
): VariantInfo => ({
  file,
  mtime: 0,
  width: 1440,
  height: null,
  widthOverride: null,
  ...overrides,
});

/** The tiles the exported file carries, read back out of its payload. */
const payloadOf = (html: string) => {
  const match =
    /<script id="fc-tiles" type="application\/json">([\s\S]*?)<\/script>/.exec(
      html,
    );
  expect(match).not.toBeNull();
  return JSON.parse((match as RegExpExecArray)[1]) as {
    free: boolean;
    perRow: number;
    cropScroll: boolean;
    theme: string;
    tiles: {
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      crop: number;
      html: string;
    }[];
  };
};

describe("placeTiles", () => {
  it("uses the width picked on the canvas over the declared one", () => {
    const [tile] = placeTiles(
      [variant("a.html", { widthOverride: 900 })],
      readView({ widths: { "a.html": 1200 } }),
    );
    expect(tile.width).toBe(900);
  });

  it("keeps a declared height as the screen but not as a cap on the page", () => {
    const [tile] = placeTiles(
      [variant("m.html", { width: 393, height: 852 })],
      readView({ heights: { "m.html": 1900 } }),
    );
    expect(tile.height).toBe(1900);
    expect(tile.viewportHeight).toBe(852);
    expect(tile.crop).toBe(0);
  });

  it("crops to the fixed height, or to a declared one, when it is on", () => {
    const tiles = placeTiles(
      [
        variant("a.html"),
        variant("m.html", { width: 393, height: 852 }),
        variant("b.html"),
      ],
      readView({ fixedHeight: 1000, perRow: 2 }),
    );
    expect(tiles.map((tile) => tile.crop)).toEqual([1000, 852, 1000]);
    expect(tiles[2].y).toBe(1000 + EXPORT_LABEL + EXPORT_GAP);
  });

  it("ignores a fixed height that is not a usable number", () => {
    expect(readView({ fixedHeight: 50 }).fixedHeight).toBe(0);
    expect(readView({ fixedHeight: "900" }).fixedHeight).toBe(0);
  });

  it("puts a variant with no place below the arranged ones", () => {
    const tiles = placeTiles(
      [
        variant("a.html"),
        variant("new.html", { width: 393 }),
        variant("b.html"),
      ],
      readView({
        free: true,
        places: { "a.html": { x: 40, y: 300 }, "b.html": { x: 2000, y: 0 } },
        heights: { "a.html": 1000, "b.html": 500 },
      }),
    );
    expect(tiles[0]).toMatchObject({ x: 40, y: 300 });
    expect(tiles[2]).toMatchObject({ x: 2000, y: 0 });
    expect(tiles[1]).toMatchObject({
      x: 0,
      y: 300 + 1000 + EXPORT_LABEL + EXPORT_GAP,
    });
  });

  it("lines up several unplaced variants in one row", () => {
    const tiles = placeTiles(
      [variant("a.html"), variant("b.html", { width: 393 })],
      readView({ free: true }),
    );
    expect(tiles.map((tile) => [tile.x, tile.y])).toEqual([
      [0, EXPORT_GAP],
      [1440 + EXPORT_GAP, EXPORT_GAP],
    ]);
  });

  it("falls back to the default height for a page nobody measured", () => {
    const [tile] = placeTiles([variant("a.html")], readView({}));
    expect(tile.height).toBe(DEFAULT_TILE_HEIGHT);
  });
});

describe("buildCanvasExport", () => {
  const build = (appearance: unknown) =>
    buildCanvasExport({
      name: "Demo",
      tiles: [
        {
          name: "a",
          index: 0,
          x: 0,
          y: 0,
          width: 1440,
          height: 900,
          crop: 0,
          html: "<p>a</p>",
        },
      ],
      free: false,
      perRow: 8,
      cropScroll: false,
      appearance: readAppearance({ appearance }),
    });

  it("carries the theme, font and pattern picked in the app", () => {
    const html = build({
      theme: "light",
      font: "alternative",
      pattern: "grid",
    });
    expect(html).toContain(
      '<html lang="en" data-theme="light" data-font="alternative" data-bg-pattern="grid">',
    );
    expect(html).toContain("family=DM+Sans");
    expect(html).not.toContain("family=Outfit");
  });

  it("follows the system under the system choice", () => {
    const html = build({ theme: "system" });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("prefers-color-scheme: light");
    expect(payloadOf(html).theme).toBe("system");
  });

  it("falls back to the defaults for anything unknown", () => {
    expect(readAppearance({ appearance: { theme: "x", font: 1 } })).toEqual({
      theme: "dark",
      font: "default",
      pattern: "default",
    });
    expect(build(null)).toContain("family=Outfit");
  });

  it("leaves Ctrl and Cmd with the wheel to the browser", () => {
    expect(build(null)).toContain(
      "if (event.ctrlKey || event.metaKey) return;",
    );
  });
});

describe("POST /api/export/[slug]/canvas", () => {
  let dir!: string;
  let cleanup!: () => Promise<void>;
  let POST!: CanvasRoute;

  const post = (slug: string, body: unknown, page = "") => {
    const url = new URL(
      `http://localhost/api/export/${slug}/canvas${page ? `?page=${page}` : ""}`,
    );
    return POST({
      params: { slug },
      url,
      request: new Request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  };

  beforeAll(async () => {
    ({ dir, cleanup } = await useTempProjects());
    POST = (await import("@/pages/api/export/[slug]/canvas"))
      .POST as unknown as CanvasRoute;
  });

  afterAll(() => cleanup());

  it("exports the width kept beside the project and the fixed height", async () => {
    const project = makeProject(dir, "sized", projectMeta("sized"));
    writeVariant(project, "wide.html");
    writeVariant(project, "phone.html", { viewport: "393x852" });
    writeFileSync(
      path.join(project, "_widths.json"),
      JSON.stringify({ "wide.html": 1024 }),
    );

    const response = await post("sized", {
      fixedHeight: 1200,
      cropScroll: true,
    });
    expect(response.status).toBe(200);
    const data = payloadOf(await response.text());
    const byName = Object.fromEntries(data.tiles.map((t) => [t.name, t]));
    expect(byName.wide).toMatchObject({ w: 1024, crop: 1200 });
    expect(byName.phone).toMatchObject({ w: 393, crop: 852 });
    expect(data.cropScroll).toBe(true);
  });
});

describe("the fixed height in the exported script", () => {
  it("crops the exported canvas to the height that was set", () => {
    expect(exportScript.SCRIPT).not.toContain("fittedCrop");
    expect(exportScript.SCRIPT).toContain("var crop = entry.tile.crop;");
    expect(exportScript.SCRIPT).toContain(
      'entry.crop.style.blockSize = crop + "px";',
    );
  });

  it("has no exception for a page of one screen", () => {
    expect(Object.keys(exportScript)).not.toContain("fittedCrop");
  });
});

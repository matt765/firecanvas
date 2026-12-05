import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { buildCanvasExport, readAppearance } from "@/utils/export-canvas";
import {
  SCRIPT,
  wheelFactor as exportWheelFactor,
} from "@/utils/export-canvas-script";

vi.mock("@/scripts/canvas/project-data", () => ({
  canvasShared: {},
  readProjectData: () => ({
    initialView: { scale: 1, x: 0, y: 0 },
    slug: "demo",
    page: "",
    vh: 9,
    vw: 14.4,
  }),
}));
vi.mock("@/scripts/canvas/canvas-dom", () => ({ stage: {}, wrap: {} }));
vi.mock("@/scripts/canvas/menus", () => ({}));
vi.mock("@/scripts/canvas/viewer", () => ({}));
vi.mock("@/scripts/canvas/pages", () => ({}));

let wheelFactor!: (pixels: number) => number;
let tabPlace!: (
  centers: number[],
  home: number,
  left: number,
  right: number,
) => number;
let transform!: (
  html: string,
  baseHref: string,
  vw: number,
  vh: number,
  growing?: boolean,
) => string;
let screenHeight!: (vh: number) => number;

beforeAll(async () => {
  vi.stubGlobal("window", { addEventListener: () => undefined });
  vi.stubGlobal("document", { getElementById: () => null });
  ({ wheelFactor } = await import("@/scripts/canvas/transform"));
  ({ tabPlace } = await import("@/scripts/canvas/page-tabs"));
  ({ transform, screenHeight } = await import("@/scripts/canvas/variant-html"));
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** Runs the reporter of a variant and hands back its click listener. */
const clickListener = () => {
  const code = transform("", "", 14.4, 9).replace(/^<script>|<\/script>$/g, "");
  const listeners: Record<string, (event: unknown) => void> = {};
  const postMessage = vi.fn();
  new Function(
    "addEventListener",
    "document",
    "parent",
    "setTimeout",
    "ResizeObserver",
    code,
  )(
    (type: string, listener: (event: unknown) => void) => {
      listeners[type] = listener;
    },
    {
      baseURI: "http://localhost:4321/variant/demo/",
      documentElement: {
        getBoundingClientRect: () => ({ height: 0 }),
        style: { setProperty: () => undefined },
      },
      getElementById: () => null,
      getElementsByName: () => [],
    },
    { postMessage },
    () => undefined,
    undefined,
  );
  return { click: listeners.click, postMessage };
};

const clickOn = (href: string) => {
  const url = new URL(href, "http://localhost:4321/variant/demo/");
  const link = { getAttribute: () => href, protocol: url.protocol };
  const event = {
    defaultPrevented: false,
    preventDefault: vi.fn(),
    target: {
      closest: (selector: string) => (selector === "a[href]" ? link : null),
    },
  };
  const { click, postMessage } = clickListener();
  click(event);
  return { postMessage, prevented: event.preventDefault.mock.calls.length > 0 };
};

describe("wheelFactor", () => {
  it("gives a mouse notch one step whatever its size", () => {
    expect(wheelFactor(-100)).toBeCloseTo(1.1);
    expect(wheelFactor(-1200)).toBeCloseTo(1.1);
    expect(wheelFactor(-48)).toBeCloseTo(1.1);
    expect(wheelFactor(120)).toBeCloseTo(1 / 1.1);
  });

  it("gives small deltas their share of a step", () => {
    const steps = Array.from({ length: 16 }, () => wheelFactor(-3));
    expect(steps.reduce((all, one) => all * one, 1)).toBeCloseTo(1.1);
  });

  it("leaves the zoom alone at no delta", () => {
    expect(wheelFactor(0)).toBe(1);
  });
});

describe("tabPlace", () => {
  it("lets a wide tab past a narrow one on its left", () => {
    /** Narrow tab at 100-140, wide tab at 140-260, stopped at the left end. */
    expect(tabPlace([120], 1, 100, 220)).toBe(0);
  });

  it("lets a wide tab past a narrow one on its right", () => {
    /** Wide tab at 100-220, narrow tab at 220-260, stopped at the right end. */
    expect(tabPlace([240], 0, 140, 260)).toBe(1);
  });

  it("keeps the tab in place while it is barely moved", () => {
    expect(tabPlace([50, 250], 1, 105, 195)).toBe(1);
  });

  it("swaps two equal tabs once an edge crosses the centre", () => {
    expect(tabPlace([50], 1, 49, 149)).toBe(0);
    expect(tabPlace([50], 1, 51, 151)).toBe(1);
  });
});

describe("transform", () => {
  it("gives a growing frame a root of one screen", () => {
    const out = transform("<p>x</p>", "/variant/a/", 14.4, 8.52, true);
    expect(screenHeight(8.52)).toBe(852);
    expect(out).toContain("var f=852;");
  });

  it("leaves the root alone in a frame with a height of its own", () => {
    expect(transform("<p>x</p>", "/variant/a/", 14.4, 9)).toContain("var f=0;");
  });

  it("handles links to a place in the page itself", () => {
    const out = transform("<p>x</p>", "/variant/a/", 14.4, 9);
    expect(out).toContain('h.charAt(0)!=="#"');
    expect(out).toContain("e.preventDefault()");
  });

  it("says the page has settled as it loads, and not before", () => {
    const code = transform("", "", 14.4, 9).replace(
      /^<script>|<\/script>$/g,
      "",
    );
    const loads: (() => void)[] = [];
    const timers: (() => void)[] = [];
    const postMessage = vi.fn();
    new Function(
      "addEventListener",
      "document",
      "parent",
      "setTimeout",
      "ResizeObserver",
      code,
    )(
      (type: string, listener: () => void) => {
        if (type === "load") loads.push(listener);
      },
      {
        baseURI: "http://localhost:4321/variant/demo/",
        documentElement: {
          getBoundingClientRect: () => ({ height: 640 }),
          style: { setProperty: () => undefined },
        },
        getElementById: () => null,
        getElementsByName: () => [],
      },
      { postMessage },
      (run: () => void) => {
        timers.push(run);
      },
      undefined,
    );
    const settled = () =>
      postMessage.mock.calls.filter(([message]) => message.s === 1);

    timers.splice(0).forEach((run) => run());
    expect(postMessage).toHaveBeenCalled();
    expect(settled()).toHaveLength(0);

    loads.forEach((run) => run());
    expect(settled()).toEqual([[{ __fc: 1, h: 640, s: 1 }, "*"]]);
  });

  it("keeps the reporter valid as a script", () => {
    const out = transform("", "", 14.4, 9, true);
    const script = /<script>([\s\S]*)<\/script>$/.exec(out);
    expect(script).not.toBeNull();
    expect(() => new Function((script as RegExpExecArray)[1])).not.toThrow();
  });
});

describe("links in a variant", () => {
  it.each([
    "https://example.com/a?b=1",
    "other.html",
    "mailto:someone@example.com",
  ])("opens nothing for %s", (href) => {
    const { postMessage, prevented } = clickOn(href);
    expect(prevented).toBe(true);
    expect(postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ __fc: 7 }),
      "*",
    );
  });

  it("still handles an anchor itself", () => {
    const { prevented, postMessage } = clickOn("#missing");
    expect(prevented).toBe(true);
    expect(postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ __fc: 7 }),
      "*",
    );
  });
});

describe("the base of a variant", () => {
  it("does not go inside a header", () => {
    const out = transform(
      '<!doctype html><html><body><header class="top">a</header></body></html>',
      "/variant/a/",
      14.4,
      9,
    );
    expect(out).toContain('<header class="top">a</header>');
    expect(out.startsWith('<!doctype html><base href="/variant/a/">')).toBe(
      true,
    );
  });

  it("goes into a head with attributes", () => {
    const out = transform(
      '<html><head lang="en"><title>t</title></head><header>a</header></html>',
      "/variant/a/",
      14.4,
      9,
    );
    expect(out).toContain('<head lang="en"><base href="/variant/a/"><title>');
  });
});

describe("zoom of the exported canvas", () => {
  it.each([-1200, -100, -48, -3, 0, 3, 48, 120])(
    "steps by the same factor as the canvas at %d px",
    (pixels) => {
      expect(exportWheelFactor(pixels)).toBe(wheelFactor(pixels));
    },
  );

  it("takes the step from the wheel distance", () => {
    expect(SCRIPT).toContain("var wheelFactor = ");
    expect(SCRIPT).toContain("scale * wheelFactor(wheelPixels(event))");
    expect(SCRIPT).not.toContain("event.deltaY < 0 ? 1.1");
  });

  it("does not zoom on a sideways swipe", () => {
    expect(SCRIPT).toContain(
      "if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;",
    );
  });
});

describe("the exported file", () => {
  const build = (screen?: number) =>
    buildCanvasExport({
      name: "Demo",
      tiles: [
        {
          name: "a",
          index: 0,
          x: 0,
          y: 0,
          width: 393,
          height: 900,
          crop: 0,
          screen,
          html: "<p>a</p>",
        },
      ],
      free: false,
      perRow: 8,
      cropScroll: false,
      appearance: readAppearance({}),
    });

  it("carries the screen of each tile", () => {
    expect(build(852)).toContain('"screen":852');
  });

  it("measures each page against its own screen", () => {
    expect(SCRIPT).toContain("entry.html + reporter(entry.screen)");
    expect(SCRIPT).toContain("tile.screen > 0 ? tile.screen : SCREEN");
  });

  it("states the same phone and browser metadata as the app", () => {
    const html = build();
    expect(html).toContain(
      '<meta name="format-detection" content="telephone=no" />',
    );
    expect(html).toContain('<meta name="theme-color" content="" />');
  });

  it("takes the browser's colour from the theme token", () => {
    expect(SCRIPT).toContain('getPropertyValue("--bg-elev")');
  });
});

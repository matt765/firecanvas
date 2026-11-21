import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { SCRIPT } from "@/utils/export-canvas-script";
import {
  resolveViewportUnits,
  VIEWPORT_UNITS_SOURCE,
} from "@/utils/viewport-units";

vi.mock("@/scripts/canvas/project-data", () => ({
  readProjectData: () => ({ slug: "demo", page: "", vh: 9, vw: 14.4 }),
}));

type Transform = (
  html: string,
  baseHref: string,
  vw: number,
  vh: number,
  growing?: boolean,
) => string;

let transform!: Transform;

beforeAll(async () => {
  ({ transform } = await import("@/scripts/canvas/variant-html"));
});

class FakeStyle {
  values: Record<string, string>;
  priorities: Record<string, string> = {};
  [index: number]: string;

  constructor(values: Record<string, string>) {
    this.values = { ...values };
    Object.keys(values).forEach((name, i) => {
      this[i] = name;
    });
  }

  get length() {
    return Object.keys(this.values).length;
  }

  getPropertyValue = (name: string) => this.values[name] ?? "";

  getPropertyPriority = (name: string) => this.priorities[name] ?? "";

  setProperty = (name: string, value: string, priority: string) => {
    this.values[name] = value;
    this.priorities[name] = priority;
  };
}

type FakeLink = {
  tagName: string;
  crossOrigin: string | null;
  dataset: Record<string, string>;
  onload?: () => void;
  onerror?: () => void;
  cloneNode: () => FakeLink;
  after: (node: FakeLink) => void;
  remove: () => void;
};

const run = (sheets: unknown[], screen = 900) => {
  const listeners: Record<string, () => void> = {};
  vi.stubGlobal("document", { styleSheets: sheets, head: null });
  vi.stubGlobal("addEventListener", (name: string, fn: () => void) => {
    listeners[name] = fn;
  });
  vi.stubGlobal("MutationObserver", undefined);
  new Function(VIEWPORT_UNITS_SOURCE + "(" + screen + ")")();
  return listeners;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const resolve = (html: string) => resolveViewportUnits(html, 1440, 900);

describe("resolveViewportUnits", () => {
  it("resolves units in a style element and a style attribute", () => {
    expect(resolve("<style>.a{height:100vh;width:50vw}</style>")).toBe(
      "<style>.a{height:900px;width:720px}</style>",
    );
    expect(resolve('<p style="height:100dvh;margin:-10vh">x</p>')).toBe(
      '<p style="height:900px;margin:-90px">x</p>',
    );
    expect(resolve("<p STYLE='width:.5vw'>x</p>")).toBe(
      "<p STYLE='width:7.2px'>x</p>",
    );
    expect(resolve("<p style=height:100vh>x</p>")).toBe(
      "<p style=height:900px>x</p>",
    );
  });

  it("resolves calc, vmin, vmax, capitals, custom properties and media queries", () => {
    expect(resolve("<style>a{height:calc(50vh - 2px)}</style>")).toContain(
      "calc(450px - 2px)",
    );
    expect(resolve("<style>a{height:calc(100vh-2px)}</style>")).toContain(
      "calc(900px-2px)",
    );
    expect(resolve("<style>a{width:10vmin;height:10vmax}</style>")).toContain(
      "width:90px;height:144px",
    );
    expect(resolve("<style>a{height:100VH;--hero:100svh}</style>")).toContain(
      "height:900px;--hero:900px",
    );
    expect(resolve("<style>@media (min-height:50vh){a{top:0}}</style>")).toBe(
      "<style>@media (min-height:450px){a{top:0}}</style>",
    );
  });

  it("leaves text, addresses and other attributes alone", () => {
    for (const html of [
      "<p>Use 100vh</p>",
      '<img src="hero-100vw.png" alt="100vh">',
      '<a href="/a/100vh">x</a>',
      '<div data-style="height:100vh" class="h-100vh"></div>',
      "<p>style=height:100vh</p>",
      '<p>a style="height:100vh" b</p>',
      "<!-- <p style='height:100vh'> -->",
      "<textarea><style>a{height:100vh}</style></textarea>",
      "<title><p style='height:100vh'></title>",
      '<script>el.style.height="100vh";</script>',
    ]) {
      expect(resolve(html)).toBe(html);
    }
  });

  it("leaves urls, data addresses and strings inside styles alone", () => {
    for (const css of [
      "background:url(hero-100vh.png)",
      "background:url(a/100vh.png)",
      'background:url("a/100vh.png")',
      "background:url('data:image/png;base64,AAA/4vh/100vh+5vw=')",
      "background:url(data:image/png;base64,AAA/4vh/100vh+5vw=)",
      "src:data:image/png;base64,AAA/4vh/100vh+5vw=",
      'content:"Use 100vh"',
      "content:'Use 100vh'",
      "/* 100vh */",
    ]) {
      expect(resolve(`<style>a{${css}}</style>`)).toBe(
        `<style>a{${css}}</style>`,
      );
    }
    expect(
      resolve(`<i style="background:url('a/100vh.png');height:100vh"></i>`),
    ).toBe(`<i style="background:url('a/100vh.png');height:900px"></i>`);
  });

  it("keeps selectors matching the classes in the markup", () => {
    for (const selector of [
      ".h-100vh",
      ".hero100vh",
      ".min-h-\\[100vh\\]",
      ".md\\:w-\\[50vw\\]",
    ]) {
      expect(resolve(`<style>${selector}{top:100vh}</style>`)).toBe(
        `<style>${selector}{top:900px}</style>`,
      );
    }
    expect(resolve("<style>a{top:var(--size-100vh)}</style>")).toContain(
      "var(--size-100vh)",
    );
  });

  it("goes on after an element that holds no units", () => {
    expect(
      resolve(
        '<head><style>a{top:0}</style></head><p class="x" hidden style="top:1vh">y</p>',
      ),
    ).toContain('style="top:9px"');
  });

  it("copes with markup that never closes", () => {
    expect(resolve("<style>a{top:1vh")).toBe("<style>a{top:9px");
    expect(resolve('<p style="top:1vh')).toBe('<p style="top:9px');
    expect(resolve("<style>a{background:url(a/1vh.png")).toBe(
      "<style>a{background:url(a/1vh.png",
    );
    expect(resolve("<!-- 1vh")).toBe("<!-- 1vh");
    expect(resolve("<script>1vh")).toBe("<script>1vh");
  });

  it("stays fast on input built to make it backtrack", () => {
    const size = 200_000;
    const digits = "1".repeat(size);
    for (const html of [
      `<style>${digits}</style>`,
      `<p style="${digits}">`,
      `<style>${"1.".repeat(size)}</style>`,
      `<style>${"-".repeat(size)}</style>`,
      `<style>${"/*".repeat(size)}</style>`,
      `<style>${"url(".repeat(size)}</style>`,
      `<style>${'"'.repeat(size)}</style>`,
      "<a ".repeat(size),
      "<!--".repeat(size),
      "<script>".repeat(size),
      "<style>".repeat(size),
      `<a ${"b ".repeat(size)}`,
      `<a ${"=".repeat(size)}`,
      digits,
    ]) {
      const started = performance.now();
      resolve(html);
      expect(performance.now() - started).toBeLessThan(500);
    }
  });

  it("gets through a very large inline image", () => {
    const image = "A".repeat(50_000_000);
    const html = `<style>a{background:url("data:image/png;base64,${image}")}</style><img src="data:image/png;base64,${image}">`;
    expect(resolve(html)).toBe(html);
  });
});

describe("transform", () => {
  it("uses the shared rules and leaves images and text alone", async () => {
    vi.stubGlobal("document", { getElementById: () => null });
    const { transform } = await import("@/scripts/canvas/variant-html");
    const out = transform(
      '<head></head><p style="height:100vh">Use 100vh</p><img src="data:image/png;base64,AA/4vh/+">',
      "/variant/a/",
      14.4,
      9,
    );
    expect(out).toContain('style="height:900px"');
    expect(out).toContain("Use 100vh");
    expect(out).toContain("base64,AA/4vh/+");
  });
});

describe("viewport units resolved inside the frame", () => {
  it("turns vh, dvh, svh and lvh into px of one screen, nested rules too", () => {
    const top = new FakeStyle({
      height: "100vh",
      "min-height": "calc(50dvh - 2rem)",
      "--tw": "10svh",
      width: "100vw",
    });
    top.priorities.height = "important";
    const nested = new FakeStyle({ "max-height": "25lvh", color: "red" });
    run([{ cssRules: [{ style: top }, { cssRules: [{ style: nested }] }] }]);

    expect(top.values.height).toBe("900px");
    expect(top.priorities.height).toBe("important");
    expect(top.values["min-height"]).toBe("calc(450px - 2rem)");
    expect(top.values["--tw"]).toBe("90px");
    expect(top.values.width).toBe("100vw");
    expect(nested.values["max-height"]).toBe("225px");
    expect(nested.values.color).toBe("red");
  });

  it("leaves a rule without vh untouched", () => {
    const style = new FakeStyle({ height: "300px" });
    const set = vi.spyOn(style, "setProperty");
    run([{ cssRules: [{ style }] }]);
    expect(set).not.toHaveBeenCalled();
  });

  it("loads an unreadable link again with crossorigin, once, and drops the original on success", () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const added: FakeLink[] = [];
    let removed = false;
    const link: FakeLink = {
      tagName: "LINK",
      crossOrigin: null,
      dataset: {},
      cloneNode: () => ({
        ...link,
        dataset: {},
        after: () => {},
        remove: () => {},
      }),
      after: (node) => {
        added.push(node);
      },
      remove: () => {
        removed = true;
      },
    };
    const sheet = {
      ownerNode: link,
      get cssRules(): unknown[] {
        throw new Error("SecurityError");
      },
    };
    const listeners = run([sheet]);
    listeners.load();

    expect(added).toHaveLength(1);
    expect(added[0].crossOrigin).toBe("anonymous");
    expect(debug).toHaveBeenCalledTimes(1);
    added[0].onload?.();
    expect(removed).toBe(true);
  });
});

describe("where the script goes", () => {
  it("runs before the reporter in a frame that grows, as one valid script", () => {
    const out = transform("<p>x</p>", "/variant/a/", 14.4, 8.52, true);
    expect(out).toContain(VIEWPORT_UNITS_SOURCE + "(852)");
    expect(out.match(/<script>/g)).toHaveLength(1);
    const script = /<script>([\s\S]*)<\/script>$/.exec(out);
    expect(() => new Function((script as RegExpExecArray)[1])).not.toThrow();
  });

  it("stays out of a frame with a height of its own", () => {
    expect(transform("<p>x</p>", "/variant/a/", 14.4, 9)).not.toContain(
      VIEWPORT_UNITS_SOURCE,
    );
  });

  it("is carried into the exported canvas without closing its script", () => {
    expect(VIEWPORT_UNITS_SOURCE).not.toContain("</");
    expect(SCRIPT).toContain(
      "var viewportUnits = " + JSON.stringify(VIEWPORT_UNITS_SOURCE) + ";",
    );
    expect(SCRIPT).toContain("try{' + viewportUnits + '(' + screen + ')}");
  });
});

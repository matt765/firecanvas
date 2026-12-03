import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import * as exportScript from "@/utils/export-canvas-script";

vi.mock("@/scripts/canvas/project-data", () => ({
  canvasShared: {},
  readProjectData: () => ({ slug: "demo", page: "", vh: 9, vw: 14.4 }),
}));
vi.mock("@/scripts/canvas/canvas-dom", () => ({ stage: null }));
vi.mock("@/scripts/canvas/frames", () => ({
  variantUrl: (file: string) => "/variant/demo/" + file,
}));
vi.mock("@/scripts/canvas/order", () => ({ order: [] }));
vi.mock("@/scripts/canvas/tile-layout", () => ({ nodeFor: () => null }));

let variantHtml!: typeof import("@/scripts/canvas/variant-html");

beforeAll(async () => {
  variantHtml = await import("@/scripts/canvas/variant-html");
});

const guardSource = () =>
  (exportScript as unknown as { LINK_GUARD?: string }).LINK_GUARD ?? "";

const BASE = "http://localhost:4321/variant/demo/";

/** Runs the guard and clicks one element, which may or may not be a link. */
const click = (
  href: string | null,
  defaultPrevented = false,
  type = "click",
) => {
  const listeners: Record<string, (event: unknown) => void> = {};
  const target = { scrollIntoView: vi.fn() };
  const scrollTo = vi.fn();
  new Function("addEventListener", "document", "scrollTo", guardSource())(
    (name: string, next: (event: unknown) => void) => {
      listeners[name] = next;
    },
    {
      getElementById: (id: string) => (id === "section" ? target : null),
      getElementsByName: () => [],
    },
    scrollTo,
  );
  const link =
    href === null
      ? null
      : {
          getAttribute: () => href,
          protocol: new URL(href, BASE).protocol,
        };
  const event = {
    type,
    defaultPrevented,
    preventDefault: vi.fn(),
    target: {
      closest: (selector: string) => (selector === "a[href]" ? link : null),
    },
  };
  listeners[type]?.(event);
  return {
    prevented: event.preventDefault.mock.calls.length > 0,
    scrolled: target.scrollIntoView.mock.calls.length > 0,
    scrollTo,
  };
};

describe("a link in a variant", () => {
  it("has a guard to run", () => {
    expect(guardSource()).not.toBe("");
  });

  it.each([
    "https://example.com/a?b=1",
    "http://localhost:4321/variant/demo/other.html",
    "other.html",
    "/",
    "mailto:someone@example.com",
    "other.html#section",
  ])("opens nothing for %s", (href) => {
    expect(click(href).prevented).toBe(true);
  });

  it("opens no tab on a middle click", () => {
    expect(click("https://example.com/", false, "auxclick").prevented).toBe(
      true,
    );
    const anchor = click("#section", false, "auxclick");
    expect(anchor.prevented).toBe(true);
    expect(anchor.scrolled).toBe(false);
  });

  it("scrolls to an anchor on its own page", () => {
    const result = click("#section");
    expect(result.prevented).toBe(true);
    expect(result.scrolled).toBe(true);
  });

  it("goes to the top for an empty anchor", () => {
    expect(click("#").scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("leaves a script link to the variant's own script", () => {
    expect(click("javascript:void(0)").prevented).toBe(false);
  });

  it("leaves a click the page handled itself", () => {
    expect(click("https://example.com/", true).prevented).toBe(false);
  });

  it("does nothing for a click outside a link", () => {
    expect(click(null).prevented).toBe(false);
  });
});

describe("every view of a variant", () => {
  it("guards the canvas and the single view", () => {
    const guard = guardSource();
    expect(guard).not.toBe("");
    expect(variantHtml.transform("<p>a</p>", BASE, 14.4, 9, true)).toContain(
      guard,
    );
    expect(variantHtml.transform("<p>a</p>", BASE, 14.4, 9)).toContain(guard);
  });

  it("does not ask the app to open a tab", () => {
    const out = variantHtml.transform("<p>a</p>", BASE, 14.4, 9);
    expect(out).not.toContain("__fc:7");
  });

  it("guards the exported canvas", () => {
    expect(exportScript.SCRIPT).toContain("var linkGuard = ");
    expect(exportScript.SCRIPT).toContain("linkGuard +");
  });
});

describe("the full size preview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the variant by its address, so its links work", async () => {
    const frame: Record<string, unknown> & { style: Record<string, string> } = {
      style: {},
      dataset: {},
      setAttribute: vi.fn(),
      addEventListener: vi.fn(),
    };
    const viewerStage = { replaceChildren: vi.fn() };
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("document", {
      getElementById: (id: string) =>
        id === "viewer"
          ? { hidden: true, parentElement: null }
          : id === "viewer-close"
            ? { focus: vi.fn() }
            : null,
      querySelector: () => viewerStage,
      createElement: () => frame,
      activeElement: null,
      body: { style: {} },
    });
    const { openViewer } = await import("@/scripts/canvas/viewer");

    openViewer("home.html", 1440);
    await Promise.resolve();

    expect(frame.src).toBe("/variant/demo/home.html");
    expect(frame.srcdoc).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(frame.setAttribute).toHaveBeenCalledWith("sandbox", "allow-scripts");
    expect(viewerStage.replaceChildren).toHaveBeenCalledWith(frame);
  });

  it("has no link guard of its own", () => {
    expect("guardLinks" in variantHtml).toBe(false);
  });
});

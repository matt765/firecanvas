import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/scripts/canvas/canvas-dom", () => ({
  stage: { addEventListener: () => undefined },
}));
vi.mock("@/scripts/canvas/frames", () => ({
  variantUrl: (file: string) => "/variant/demo/" + file,
}));
vi.mock("@/scripts/canvas/order", () => ({
  order: ["a.html", "b.html", "c.html"],
}));
vi.mock("@/scripts/canvas/tile-layout", () => ({
  nodeFor: (file: string) => ({
    dataset: { vw: file === "b.html" ? "3.9" : "" },
  }),
}));

type Listener = (event: unknown) => void;

const makeElement = () => {
  const listeners: Record<string, Listener> = {};
  return {
    listeners,
    hidden: true,
    disabled: false,
    textContent: "",
    href: "",
    style: {} as Record<string, string>,
    dataset: {},
    parentElement: null,
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    setAttribute: () => undefined,
    replaceChildren: vi.fn(),
    focus: vi.fn(),
  };
};

const elements = {
  viewer: makeElement(),
  "viewer-name": makeElement(),
  "viewer-link": makeElement(),
  "viewer-close": makeElement(),
  "viewer-prev": makeElement(),
  "viewer-next": makeElement(),
};
const viewerStage = makeElement();
const documentListeners: Record<string, Listener> = {};
const frames: ReturnType<typeof makeElement>[] = [];

let viewer!: typeof import("@/scripts/canvas/viewer");

const press = (key: string) => {
  const event = {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    target: null,
    preventDefault: vi.fn(),
  };
  documentListeners.keydown(event);
  return event;
};

beforeAll(async () => {
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", {
    getElementById: (id: string) =>
      elements[id as keyof typeof elements] ?? null,
    querySelector: (selector: string) =>
      selector === ".viewer-stage" ? viewerStage : null,
    createElement: () => {
      const frame = makeElement();
      frames.push(frame);
      return frame;
    },
    addEventListener: (type: string, listener: Listener) => {
      documentListeners[type] = listener;
    },
    activeElement: null,
    body: { style: {} },
  });
  viewer = await import("@/scripts/canvas/viewer");
  viewer.initViewer();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("stepping through variants in the full size preview", () => {
  it("switches off the previous button on the first variant", () => {
    viewer.openViewer("a.html", 0);
    expect(elements["viewer-prev"].disabled).toBe(true);
    expect(elements["viewer-next"].disabled).toBe(false);
  });

  it("moves to the next variant in the canvas order, at its own width", () => {
    elements["viewer-next"].listeners.click({});
    expect(elements["viewer-name"].textContent).toBe("b.html");
    expect(elements["viewer-link"].href).toBe("/variant/demo/b.html");
    const frame = frames[frames.length - 1] as unknown as { src: string };
    expect(frame.src).toBe("/variant/demo/b.html");
    expect(frames[frames.length - 1].style.width).toBe("390px");
    expect(elements["viewer-prev"].disabled).toBe(false);
  });

  it("steps with the side arrows and stops at the last variant", () => {
    expect(press("ArrowRight").preventDefault).toHaveBeenCalled();
    expect(elements["viewer-name"].textContent).toBe("c.html");
    expect(elements["viewer-next"].disabled).toBe(true);
    press("ArrowRight");
    expect(elements["viewer-name"].textContent).toBe("c.html");
    press("ArrowLeft");
    expect(elements["viewer-name"].textContent).toBe("b.html");
  });

  it("leaves the up and down arrows alone", () => {
    expect(press("ArrowUp").preventDefault).not.toHaveBeenCalled();
    expect(elements["viewer-name"].textContent).toBe("b.html");
  });

  it("does nothing once the preview is closed", () => {
    viewer.closeViewer();
    press("ArrowLeft");
    expect(elements["viewer-name"].textContent).toBe("b.html");
  });
});

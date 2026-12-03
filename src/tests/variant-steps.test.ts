import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SINGLE_STEP_KEYS,
  startIndex,
  stepFile,
  stepForKey,
  stepKeysBlocked,
  VIEWER_STEP_KEYS,
} from "@/scripts/canvas/variant-steps";

const FILES = ["a.html", "b.html", "c.html"];

const keyEvent = (key: string, extra: Partial<KeyboardEvent> = {}) =>
  ({
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    target: null,
    ...extra,
  }) as KeyboardEvent;

describe("startIndex", () => {
  it("opens on the variant the address names", () => {
    expect(startIndex(FILES, "c.html")).toBe(2);
  });

  it("falls back to the first variant without a name", () => {
    expect(startIndex(FILES, null)).toBe(0);
    expect(startIndex(FILES, "")).toBe(0);
  });

  it("falls back to the first variant for a name not on the page", () => {
    expect(startIndex(FILES, "missing.html")).toBe(0);
    expect(startIndex(FILES, "A.html")).toBe(0);
    expect(startIndex([], "a.html")).toBe(0);
  });
});

describe("stepFile", () => {
  it("returns the neighbour on either side", () => {
    expect(stepFile(FILES, "b.html", -1)).toBe("a.html");
    expect(stepFile(FILES, "b.html", 1)).toBe("c.html");
  });

  it("stops at both ends instead of wrapping", () => {
    expect(stepFile(FILES, "a.html", -1)).toBeNull();
    expect(stepFile(FILES, "c.html", 1)).toBeNull();
  });

  it("has no neighbour for a file not in the list", () => {
    expect(stepFile(FILES, "gone.html", 1)).toBeNull();
    expect(stepFile(["a.html"], "a.html", 1)).toBeNull();
  });
});

describe("stepForKey", () => {
  it("maps all four arrows in the single view", () => {
    expect(stepForKey(keyEvent("ArrowUp"), SINGLE_STEP_KEYS)).toBe(-1);
    expect(stepForKey(keyEvent("ArrowLeft"), SINGLE_STEP_KEYS)).toBe(-1);
    expect(stepForKey(keyEvent("ArrowDown"), SINGLE_STEP_KEYS)).toBe(1);
    expect(stepForKey(keyEvent("ArrowRight"), SINGLE_STEP_KEYS)).toBe(1);
  });

  it("maps only the side arrows in the viewer", () => {
    expect(stepForKey(keyEvent("ArrowLeft"), VIEWER_STEP_KEYS)).toBe(-1);
    expect(stepForKey(keyEvent("ArrowRight"), VIEWER_STEP_KEYS)).toBe(1);
    expect(stepForKey(keyEvent("ArrowUp"), VIEWER_STEP_KEYS)).toBe(0);
    expect(stepForKey(keyEvent("ArrowDown"), VIEWER_STEP_KEYS)).toBe(0);
  });

  it("ignores other keys and arrows held with a modifier", () => {
    expect(stepForKey(keyEvent("Enter"), SINGLE_STEP_KEYS)).toBe(0);
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
      expect(
        stepForKey(
          keyEvent("ArrowRight", { [modifier]: true }),
          SINGLE_STEP_KEYS,
        ),
      ).toBe(0);
    }
  });
});

describe("stepKeysBlocked", () => {
  class FakeElement {
    constructor(
      readonly tagName: string,
      readonly isContentEditable = false,
    ) {}
  }

  const stubDom = (overlayOpen: boolean) => {
    const querySelector = vi.fn(() => (overlayOpen ? {} : null));
    vi.stubGlobal("HTMLElement", FakeElement);
    vi.stubGlobal("document", { querySelector });
    return querySelector;
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lets the keys through with nothing else open", () => {
    stubDom(false);
    expect(
      stepKeysBlocked(
        keyEvent("ArrowDown", {
          target: new FakeElement("BUTTON") as unknown as EventTarget,
        }),
      ),
    ).toBe(false);
    expect(stepKeysBlocked(keyEvent("ArrowDown"))).toBe(false);
  });

  it("stands down in a text field, a select or editable content", () => {
    stubDom(false);
    for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) {
      const target = new FakeElement(tag) as unknown as EventTarget;
      expect(stepKeysBlocked(keyEvent("ArrowDown", { target }))).toBe(true);
    }
    const editable = new FakeElement("DIV", true) as unknown as EventTarget;
    expect(stepKeysBlocked(keyEvent("ArrowDown", { target: editable }))).toBe(
      true,
    );
  });

  it("stands down under the canvas key overlays and an open note editor", () => {
    const querySelector = stubDom(true);
    expect(stepKeysBlocked(keyEvent("ArrowDown"))).toBe(true);
    expect(querySelector).toHaveBeenCalledWith(
      'dialog[open], [data-vaul-drawer][data-state="open"], [popover="auto"]:popover-open:not(#note-popover), #note-editor:popover-open',
    );
  });
});

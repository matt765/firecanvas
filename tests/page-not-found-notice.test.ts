import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initProjectPage } from "@/scripts/canvas/canvas-page";

vi.mock("@/scripts/canvas/canvas-dom", () => ({ stage: null, wrap: null }));
vi.mock("@/scripts/canvas/empty-project", () => ({
  initCopyPath: vi.fn(),
  initDeleteProject: vi.fn(),
  initEmptyLive: vi.fn(),
  initRenameProject: vi.fn(),
}));
vi.mock("@/scripts/canvas/frames", () => ({ initFrames: vi.fn() }));
vi.mock("@/scripts/canvas/layout-controls", () => ({
  initLayoutControls: vi.fn(),
  initViewActions: vi.fn(),
}));
vi.mock("@/scripts/canvas/layout-switch", () => ({
  initLayoutSwitch: vi.fn(),
}));
vi.mock("@/scripts/canvas/live-updates", () => ({ initLiveUpdates: vi.fn() }));
vi.mock("@/scripts/canvas/menus", () => ({
  initMenuResize: vi.fn(),
  initMenus: vi.fn(),
}));
vi.mock("@/scripts/canvas/notes", () => ({ initNotes: vi.fn() }));
vi.mock("@/scripts/canvas/order", () => ({
  initDragReorder: vi.fn(),
  initMoveButtons: vi.fn(),
  initOrder: vi.fn(),
  startOrder: vi.fn(),
}));
vi.mock("@/scripts/canvas/page-tabs", () => ({ initPageTabs: vi.fn() }));
vi.mock("@/scripts/canvas/pages", () => ({ initPages: vi.fn() }));
vi.mock("@/scripts/canvas/single-view", () => ({ initSingleView: vi.fn() }));
vi.mock("@/scripts/canvas/tile-layout", () => ({ initTileLayout: vi.fn() }));
vi.mock("@/scripts/canvas/transform", () => ({
  apply: vi.fn(),
  initTransform: vi.fn(),
}));
vi.mock("@/scripts/canvas/variant-actions", () => ({
  initVariantActions: vi.fn(),
}));
vi.mock("@/scripts/canvas/viewer", () => ({ initViewer: vi.fn() }));
vi.mock("@/scripts/canvas/widths", () => ({ initWidthMenu: vi.fn() }));
vi.mock("@/scripts/dialogs/common-width-dialog", () => ({
  initCommonWidthDialog: vi.fn(),
}));

describe("arriving from a page that does not exist", () => {
  const toast = vi.fn();
  const replaceState = vi.fn();
  let listeners: Record<string, () => void> = {};

  const open = (search: string) => {
    vi.stubGlobal("location", {
      search,
      pathname: "/projects/demo",
      hash: "#top",
    });
    initProjectPage();
  };

  beforeEach(() => {
    listeners = {};
    toast.mockClear();
    replaceState.mockClear();
    vi.stubGlobal("window", { fcToast: toast });
    vi.stubGlobal("history", { state: { kept: true }, replaceState });
    vi.stubGlobal("document", {
      addEventListener: (name: string, handler: () => void) => {
        listeners[name] = handler;
      },
      querySelectorAll: () => [],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says so once the page is ready", () => {
    open("?pagenotfound");
    expect(toast).not.toHaveBeenCalled();

    listeners.DOMContentLoaded();

    expect(toast).toHaveBeenCalledExactlyOnceWith("Page not found", "error");
  });

  it("takes the marker off the address, so a reload stays silent", () => {
    open("?pagenotfound");
    expect(replaceState).toHaveBeenCalledExactlyOnceWith(
      { kept: true },
      "",
      "/projects/demo#top",
    );
  });

  it("keeps the rest of the query", () => {
    open("?zoom=2&pagenotfound");
    expect(replaceState.mock.calls[0][2]).toBe("/projects/demo?zoom=2#top");
  });

  it("does nothing on an ordinary visit", () => {
    open("?page=about");
    expect(replaceState).not.toHaveBeenCalled();
    expect(listeners.DOMContentLoaded).toBeUndefined();
  });
});

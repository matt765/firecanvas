import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";
import { initToast } from "@/scripts/common/toast";
import { dialogToast } from "@/scripts/dialogs/dialog-status";

const fakeElement = () => {
  const listeners: Record<string, () => void> = {};
  return {
    dataset: {} as Record<string, string>,
    hovered: false,
    popoverOpen: false,
    textContent: "",
    addEventListener: (name: string, listener: () => void) => {
      listeners[name] = listener;
    },
    fire: (name: string) => {
      listeners[name]();
    },
    getBoundingClientRect: () => ({}),
    hidePopover() {
      this.popoverOpen = false;
    },
    matches(selector: string) {
      return selector === ":hover" ? this.hovered : this.popoverOpen;
    },
    showPopover() {
      this.popoverOpen = true;
    },
  };
};

const fakeToast = () => ({
  dataset: {} as Record<string, string>,
  ariaLive: "polite",
  role: "status",
  textContent: "",
  addEventListener: () => undefined,
  getBoundingClientRect: () => ({}),
  hidePopover: () => undefined,
  matches: () => false,
  showPopover: () => undefined,
});

describe("error toast", () => {
  let toast: ReturnType<typeof fakeElement>;

  beforeEach(() => {
    vi.useFakeTimers();
    toast = fakeElement();
    vi.stubGlobal("document", { getElementById: () => toast });
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    initToast();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("leaves a regular message up for three seconds", () => {
    window.fcToast?.("Saved");
    vi.advanceTimersByTime(2999);
    expect(toast.dataset.open).toBe("true");
    vi.advanceTimersByTime(1);
    expect(toast.dataset.open).toBeUndefined();
  });

  it("keeps an error up longer than a regular message", () => {
    window.fcToast?.("Failed", "error");
    vi.advanceTimersByTime(7999);
    expect(toast.dataset.open).toBe("true");
    vi.advanceTimersByTime(1);
    expect(toast.dataset.open).toBeUndefined();
  });

  it("holds an error while the pointer is on it", () => {
    window.fcToast?.("Failed", "error");
    toast.hovered = true;
    toast.fire("mouseenter");
    vi.advanceTimersByTime(60000);
    expect(toast.dataset.open).toBe("true");
    toast.hovered = false;
    toast.fire("mouseleave");
    vi.advanceTimersByTime(8000);
    expect(toast.dataset.open).toBeUndefined();
  });

  it("does not hold a regular message", () => {
    window.fcToast?.("Saved");
    toast.hovered = true;
    toast.fire("mouseenter");
    vi.advanceTimersByTime(3000);
    expect(toast.dataset.open).toBeUndefined();
  });

  it("holds an error that arrives under the pointer", () => {
    toast.hovered = true;
    window.fcToast?.("Failed", "error");
    vi.advanceTimersByTime(60000);
    expect(toast.dataset.open).toBe("true");
  });

  it("does not bring back a toast dismissed under the pointer", () => {
    window.fcToast?.("Failed", "error");
    toast.fire("mouseenter");
    toast.fire("click");
    toast.fire("mouseleave");
    expect(toast.dataset.open).toBeUndefined();
    vi.advanceTimersByTime(8000);
    expect(toast.dataset.open).toBeUndefined();
  });
});

describe("toast role", () => {
  let toast: ReturnType<typeof fakeToast>;

  beforeEach(() => {
    vi.useFakeTimers();
    toast = fakeToast();
    vi.stubGlobal("document", { getElementById: () => toast });
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", { getItem: () => null });
    initToast();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("makes an error an alert", () => {
    window.fcToast?.("Failed", "error");
    expect(toast.role).toBe("alert");
    expect(toast.ariaLive).toBe("assertive");
  });

  it("gives a regular message back the status role", () => {
    window.fcToast?.("Failed", "error");
    window.fcToast?.("Saved");
    expect(toast.role).toBe("status");
    expect(toast.ariaLive).toBe("polite");
  });
});

describe("status inside a dialog", () => {
  const fakeDialog = () => {
    const children: { textContent: string; role: string | null }[] = [];
    return {
      children,
      appendChild: (child: { textContent: string; role: string | null }) => {
        children.push(child);
      },
    };
  };

  beforeEach(() => {
    vi.stubGlobal("document", {
      createElement: () => ({ className: "", role: null, textContent: "" }),
    });
    vi.stubGlobal("window", { fcToast: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is in place, empty, before the first message", () => {
    const dialog = fakeDialog();
    dialogToast(dialog as unknown as HTMLElement);
    expect(dialog.children).toHaveLength(1);
    expect(dialog.children[0].textContent).toBe("");
    expect(dialog.children[0].role).toBe("status");
  });

  it("carries the message and still shows the toast", () => {
    const dialog = fakeDialog();
    const toast = dialogToast(dialog as unknown as HTMLElement);
    toast("Could not copy the path", "error");
    expect(dialog.children[0].textContent).toBe("Could not copy the path");
    expect(dialog.children[0].role).toBe("alert");
    expect(window.fcToast).toHaveBeenCalledWith(
      "Could not copy the path",
      "error",
    );
  });

  it("goes back to the status role for a regular message", () => {
    const dialog = fakeDialog();
    const toast = dialogToast(dialog as unknown as HTMLElement);
    toast("Could not copy the path", "error");
    toast("Path copied");
    expect(dialog.children[0].role).toBe("status");
  });
});

describe("connection indicator", () => {
  let indicator: ReturnType<typeof fakeElement>;

  beforeEach(() => {
    vi.useFakeTimers();
    indicator = fakeElement();
    vi.stubGlobal("document", { getElementById: () => indicator });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("stays until the connection is back", () => {
    showConnectionLost("Lost the connection");
    vi.advanceTimersByTime(3600000);
    expect(indicator.dataset.open).toBe("true");
    expect(indicator.textContent).toBe("Lost the connection");
    hideConnectionLost();
    expect(indicator.dataset.open).toBeUndefined();
  });

  it("takes a newer message while it is up", () => {
    showConnectionLost("Lost the connection");
    showConnectionLost("Reload the page");
    expect(indicator.textContent).toBe("Reload the page");
    expect(indicator.dataset.open).toBe("true");
  });

  it("does nothing on a page without the element", () => {
    vi.stubGlobal("document", { getElementById: () => null });
    expect(() => {
      showConnectionLost("Lost the connection");
      hideConnectionLost();
    }).not.toThrow();
  });
});

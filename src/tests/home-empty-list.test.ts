import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initEmptyListLive } from "@/scripts/home/empty-list-live";

class FakeSource {
  static CLOSED = 2;
  static made: FakeSource[] = [];
  closed = false;
  readyState = 0;
  listeners: Record<string, (event: { data?: string }) => void> = {};

  constructor(public url: string) {
    FakeSource.made.push(this);
  }

  addEventListener(name: string, listener: (event: { data?: string }) => void) {
    this.listeners[name] = listener;
  }

  close() {
    this.closed = true;
  }
}

describe("empty project list", () => {
  const reload = vi.fn();
  const handlers: Record<string, () => void> = {};
  const page = { hidden: false };
  const indicator = {
    dataset: {} as Record<string, string>,
    textContent: "",
    getBoundingClientRect: () => ({}),
    matches: () => true,
    showPopover: () => undefined,
  };

  beforeEach(() => {
    FakeSource.made = [];
    reload.mockClear();
    page.hidden = false;
    delete indicator.dataset.open;
    vi.stubGlobal("EventSource", FakeSource);
    vi.stubGlobal("location", { reload });
    vi.stubGlobal("window", {
      addEventListener: (name: string, handler: () => void) => {
        handlers[name] = handler;
      },
    });
    vi.stubGlobal("document", {
      get hidden() {
        return page.hidden;
      },
      addEventListener: (name: string, handler: () => void) => {
        handlers[name] = handler;
      },
      getElementById: () => indicator,
    });
    initEmptyListLive();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const send = (source: FakeSource, projects: unknown[]) => {
    source.listeners.state({ data: JSON.stringify({ projects }) });
  };

  it("stays while there is still nothing to list", () => {
    send(FakeSource.made[0], []);
    expect(reload).not.toHaveBeenCalled();
  });

  it("draws the page again once a project appears", () => {
    send(FakeSource.made[0], [{ slug: "first" }]);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(FakeSource.made[0].closed).toBe(true);
  });

  it("ignores a broken event", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {
      return undefined;
    });
    FakeSource.made[0].listeners.state({ data: "{" });
    expect(reload).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("holds no stream while the tab is hidden and asks again on return", () => {
    page.hidden = true;
    handlers.visibilitychange();
    expect(FakeSource.made[0].closed).toBe(true);
    page.hidden = false;
    handlers.visibilitychange();
    expect(FakeSource.made).toHaveLength(2);
  });

  it("shows a lost stream until it is back", () => {
    FakeSource.made[0].listeners.error({});
    expect(indicator.dataset.open).toBe("true");
    FakeSource.made[0].listeners.open({});
    expect(indicator.dataset.open).toBeUndefined();
  });

  it("says so when the browser gives up on the stream", () => {
    const source = FakeSource.made[0];
    source.readyState = FakeSource.CLOSED;
    source.listeners.error({});
    expect(source.closed).toBe(true);
    expect(indicator.textContent).toBe(
      "Live updates stopped. Reload the page.",
    );
  });
});

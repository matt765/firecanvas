import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_BUSY_MESSAGE, API_TIMEOUT_MESSAGE } from "@/scripts/common/api";
import { initCardActions } from "@/scripts/home/card-actions";
import type { HomeState } from "@/scripts/home/home-context";

type Click = (event: Event) => void;

const dialogOpen = vi.fn();
let click: Click;
let state: HomeState;

const clickAction = (action: string) => {
  const card = { dataset: { slug: "demo", count: "1" } };
  const button = {
    dataset: { action },
    closest: (selector: string) => (selector === ".project" ? card : null),
  };
  click({
    target: { closest: () => button },
  } as unknown as Event);
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  dialogOpen.mockClear();
  vi.stubGlobal("window", { fcDialog: { open: dialogOpen } });
  state = { sending: false, customOrder: [] } as unknown as HomeState;
  initCardActions({
    list: {
      addEventListener: (_type: string, listener: Click) => {
        click = listener;
      },
    } as unknown as HTMLElement,
    state,
    cards: () => [],
    customRank: () => 0,
    adoptUnseen: () => undefined,
    saveOrder: () => undefined,
  });
});

describe("project actions on the home page", () => {
  it("sends one copy for two clicks and says why the second did nothing", async () => {
    const server = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", server);

    clickAction("duplicate");
    clickAction("duplicate");
    await settle();

    expect(server).toHaveBeenCalledOnce();
    expect(dialogOpen).toHaveBeenCalledOnce();
    expect(dialogOpen.mock.calls[0][0].text).toBe(API_BUSY_MESSAGE);
  });

  it("frees the page after a timeout and reports it", async () => {
    const timedOut = new DOMException("signal timed out", "TimeoutError");
    const server = vi.fn().mockRejectedValue(timedOut);
    vi.stubGlobal("fetch", server);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    clickAction("duplicate");
    await settle();

    expect(state.sending).toBe(false);
    expect(dialogOpen.mock.calls[0][0].text).toBe(API_TIMEOUT_MESSAGE);
  });
});

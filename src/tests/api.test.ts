import { afterEach, describe, expect, it, vi } from "vitest";

import {
  API_BUSY_MESSAGE,
  API_TIMEOUT_MESSAGE,
  API_TIMEOUT_MS,
  apiErrorMessage,
  apiFetch,
  apiFetchOnce,
  LONG_API_TIMEOUT_MS,
} from "@/scripts/common/api";

/** Answers only when the request is called off, as a server that went quiet. */
const silentServer = () =>
  vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason);
        });
      }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("passes the request through and returns the answer", async () => {
    const answer = new Response("ok");
    const server = vi.fn().mockResolvedValue(answer);
    vi.stubGlobal("fetch", server);

    const body = JSON.stringify({ name: "a" });
    await expect(apiFetch("/x", { method: "PUT", body })).resolves.toBe(answer);
    expect(server.mock.calls[0][0]).toBe("/x");
    expect(server.mock.calls[0][1]).toMatchObject({ method: "PUT", body });
    expect(server.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("gives up after the limit and says so", async () => {
    vi.stubGlobal("fetch", silentServer());

    const request = apiFetch("/x", {}, 50).catch(apiErrorMessage);

    await expect(request).resolves.toBe(API_TIMEOUT_MESSAGE);
  });

  it("does not give up before the limit", async () => {
    vi.stubGlobal("fetch", silentServer());
    const settled = vi.fn();

    const request = apiFetch("/x", {}, 200).catch(settled);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(settled).not.toHaveBeenCalled();

    await request;
    expect(settled).toHaveBeenCalledOnce();
  });

  it("still obeys the caller's own signal", async () => {
    vi.stubGlobal("fetch", silentServer());
    const walkOut = new AbortController();

    const request = apiFetch("/x", { signal: walkOut.signal });
    walkOut.abort();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    expect(walkOut.signal.aborted).toBe(true);
  });

  it("applies the limit next to the caller's signal, and leaves it unaborted", async () => {
    vi.stubGlobal("fetch", silentServer());
    const walkOut = new AbortController();

    const request = apiFetch("/x", { signal: walkOut.signal }, 50).catch(
      apiErrorMessage,
    );

    await expect(request).resolves.toBe(API_TIMEOUT_MESSAGE);
    expect(walkOut.signal.aborted).toBe(false);
  });

  it("keeps the caller's signal where the browser cannot combine them", async () => {
    vi.stubGlobal("fetch", silentServer());
    const combine = AbortSignal.any;
    Object.defineProperty(AbortSignal, "any", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    const walkOut = new AbortController();

    try {
      const request = apiFetch("/x", { signal: walkOut.signal });
      walkOut.abort();
      await expect(request).rejects.toMatchObject({ name: "AbortError" });
    } finally {
      AbortSignal.any = combine;
    }
  });

  it("gives long work a longer limit", () => {
    expect(API_TIMEOUT_MS).toBeGreaterThanOrEqual(10 * 60 * 1000);
    expect(LONG_API_TIMEOUT_MS).toBeGreaterThan(API_TIMEOUT_MS);
  });
});

describe("apiFetchOnce", () => {
  it("refuses a repeat of a request still running", async () => {
    let answer!: (response: Response) => void;
    const server = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    vi.stubGlobal("fetch", server);

    const first = apiFetchOnce("/x", { method: "POST" });
    await expect(
      apiFetchOnce("/x", { method: "POST" }).catch(apiErrorMessage),
    ).resolves.toBe(API_BUSY_MESSAGE);
    expect(server).toHaveBeenCalledOnce();

    answer(new Response("ok"));
    await first;
  });

  it("lets a different request through", async () => {
    const server = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", server);

    void apiFetchOnce("/one", { method: "POST" });
    void apiFetchOnce("/two", { method: "POST" });

    expect(server).toHaveBeenCalledTimes(2);
  });

  it("allows the request again once it has ended, failed or not", async () => {
    const server = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", server);

    await expect(
      apiFetchOnce("/x", { method: "POST" }).catch(apiErrorMessage),
    ).resolves.toBe("Could not reach the server");
    await expect(
      apiFetchOnce("/x", { method: "POST" }),
    ).resolves.toBeInstanceOf(Response);
  });
});

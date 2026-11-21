import { beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({ present: false }));

vi.mock("node:fs", async (original) => {
  const real = await original<typeof import("node:fs")>();
  return { ...real, existsSync: () => fs.present };
});

beforeEach(() => {
  vi.resetModules();
  fs.present = false;
});

describe("a browser installed while the app runs", () => {
  it("is found by a fresh look, and stays remembered after it", async () => {
    const { findBrowser } = await import("@/utils/browser-shot");
    expect(findBrowser()).toBeNull();

    fs.present = true;
    expect(findBrowser()).toBeNull();
    expect(findBrowser(true)).not.toBeNull();
    expect(findBrowser()).not.toBeNull();
  });
});

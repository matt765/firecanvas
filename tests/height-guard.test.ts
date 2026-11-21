import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createHeightGuard, SCRIPT } from "@/utils/export-canvas-script";

const SCREEN = 900;
const FRAME_MS = 16;

const setup = () => {
  const applied: number[] = [];
  const report = createHeightGuard((height) => {
    applied.push(height);
  }, SCREEN);
  return { applied, report };
};

/** Each step reports what the page measures inside the frame it just got. */
const feedLoop = (
  report: (height: number) => void,
  applied: number[],
  measure: (frame: number) => number,
  steps: number,
) => {
  for (let i = 0; i < steps; i++) {
    report(measure(applied.at(-1) ?? 2200));
    vi.advanceTimersByTime(FRAME_MS);
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the height guard", () => {
  it("stops a page that grows by a fixed step", () => {
    const { applied, report } = setup();
    feedLoop(report, applied, (frame) => frame + 20, 400);
    expect(applied.at(-1)).toBe(SCREEN);
    expect(Math.max(...applied)).toBeLessThan(2500);
  });

  it("stops a page that grows faster and faster", () => {
    const { applied, report } = setup();
    feedLoop(report, applied, (frame) => Math.round(frame * 1.2), 400);
    expect(applied.at(-1)).toBe(SCREEN);
    expect(Math.max(...applied)).toBeLessThan(100000);
  });

  it("stops two full-screen sections, each as tall as the frame", () => {
    const { applied, report } = setup();
    feedLoop(report, applied, (frame) => frame * 2, 400);
    expect(applied.at(-1)).toBe(SCREEN);
  });

  it("freezes at once on a height no page has", () => {
    const { applied, report } = setup();
    report(33554432);
    expect(applied).toEqual([SCREEN]);
  });

  it("ignores everything after freezing", () => {
    const { applied, report } = setup();
    report(33554432);
    report(1500);
    expect(applied).toEqual([SCREEN]);
  });

  it("keeps a long page that grows once after its images land", () => {
    const { applied, report } = setup();
    report(4000);
    vi.advanceTimersByTime(300);
    report(12000);
    vi.advanceTimersByTime(5000);
    expect(applied).toEqual([4000, 12000]);
  });

  it("keeps a page that grows many times in a row on its own", () => {
    const { applied, report } = setup();
    for (let height = 1000; height <= 9000; height += 200) {
      report(height);
      vi.advanceTimersByTime(40);
    }
    vi.advanceTimersByTime(2000);
    expect(applied.at(-1)).toBe(9000);
  });

  it("keeps a page whose growth ends right as the frame is held", () => {
    const { applied, report } = setup();
    for (let height = 1000; height <= 1600; height += 100) {
      report(height);
      vi.advanceTimersByTime(20);
    }
    vi.advanceTimersByTime(3000);
    expect(applied.at(-1)).toBe(1600);
  });

  it("follows a page that shrinks", () => {
    const { applied, report } = setup();
    report(3000);
    vi.advanceTimersByTime(1000);
    report(1200);
    expect(applied).toEqual([3000, 1200]);
  });

  it("takes no zero height", () => {
    const { applied, report } = setup();
    report(0);
    expect(applied).toEqual([]);
  });

  it("is carried into the exported script as working source", () => {
    expect(SCRIPT).toContain("var createHeightGuard = (");
    expect(() => new Function(SCRIPT)).not.toThrow();
    const source = /var createHeightGuard = ([\s\S]*?);\n {2}\/\*\*/.exec(
      SCRIPT,
    );
    expect(source).not.toBeNull();
    const applied: number[] = [];
    const guard = new Function(
      "return " + (source as RegExpExecArray)[1],
    )() as typeof createHeightGuard;
    guard((height) => {
      applied.push(height);
    }, SCREEN)(33554432);
    expect(applied).toEqual([SCREEN]);
  });
});

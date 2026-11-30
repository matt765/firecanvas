import { describe, expect, it } from "vitest";

import { matchesStyle } from "@/scripts/dialogs/design-system-dialog";

describe("design system search", () => {
  it("shows every card for an empty or blank term", () => {
    expect(matchesStyle("stripe", "Purple gradients.", "")).toBe(true);
    expect(matchesStyle("stripe", "Purple gradients.", "   ")).toBe(true);
  });

  it("matches the name in any letter case", () => {
    expect(matchesStyle("stripe", "Purple gradients.", "STRI")).toBe(true);
  });

  it("matches the blurb in any letter case", () => {
    expect(matchesStyle("stripe", "Purple gradients.", "purple")).toBe(true);
    expect(matchesStyle("stripe", "Purple gradients.", " GRADIENT ")).toBe(
      true,
    );
  });

  it("misses a term found in neither", () => {
    expect(matchesStyle("stripe", "Purple gradients.", "neon")).toBe(false);
    expect(matchesStyle("stripe", "", "neon")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { isValidSlug } from "@/utils/projects";

/**
 * Slug validation is the gate in front of every filesystem call, including a
 * recursive delete, so it is tested on its own rather than only through them.
 */
describe("isValidSlug", () => {
  it("accepts lowercase names with digits and inner dashes", () => {
    expect(isValidSlug("landing")).toBe(true);
    expect(isValidSlug("landing-page-2")).toBe(true);
    expect(isValidSlug("a")).toBe(true);
    expect(isValidSlug("2026-redesign")).toBe(true);
  });

  it("rejects traversal and separators", () => {
    expect(isValidSlug("..")).toBe(false);
    expect(isValidSlug("../etc")).toBe(false);
    expect(isValidSlug("a/b")).toBe(false);
    expect(isValidSlug("a\\b")).toBe(false);
    expect(isValidSlug("a\0b")).toBe(false);
  });

  it("rejects anything that is not a plain lowercase folder name", () => {
    expect(isValidSlug("")).toBe(false);
    expect(isValidSlug("-leading")).toBe(false);
    expect(isValidSlug("Upper")).toBe(false);
    expect(isValidSlug("with space")).toBe(false);
    expect(isValidSlug("dot.name")).toBe(false);
    expect(isValidSlug("_meta")).toBe(false);
    expect(isValidSlug("emoji-🔥")).toBe(false);
  });

  it("allows a trailing dash but caps the whole slug at 64", () => {
    expect(isValidSlug("trailing-")).toBe(true);
    expect(isValidSlug("a".repeat(64))).toBe(true);
    expect(isValidSlug("a".repeat(65))).toBe(false);
  });
});

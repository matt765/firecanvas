import { describe, expect, it } from "vitest";

import { slugify } from "@/utils/slugify";

describe("slugify", () => {
  it("lowercases and joins words with a single dash", () => {
    expect(slugify("Landing Page")).toBe("landing-page");
    expect(slugify("  spaced   out  ")).toBe("spaced-out");
  });

  it("strips diacritics instead of dropping the letters", () => {
    expect(slugify("Łódź Café")).toBe("lodz-cafe");
    expect(slugify("Zażółć gęślą")).toBe("zazolc-gesla");
  });

  it("drops characters that cannot appear in a folder name", () => {
    expect(slugify("a/b\\c:d")).toBe("abcd");
    expect(slugify("hi! (v2)")).toBe("hi-v2");
  });

  it("caps the length", () => {
    expect(slugify("a".repeat(200))).toHaveLength(64);
  });

  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("!!!")).toBe("");
    expect(slugify("Привет")).toBe("");
    expect(slugify("日本語")).toBe("");
  });

  it("turns an underscore into a dash", () => {
    expect(slugify("projekt_v2")).toBe("projekt-v2");
    expect(slugify("a_ _b")).toBe("a-b");
  });

  it("trims dashes and spaces at both ends", () => {
    expect(slugify("-landing-")).toBe("landing");
    expect(slugify(" -- Landing page -- ")).toBe("landing-page");
    expect(slugify("_draft_")).toBe("draft");
    expect(slugify("Żółć")).toBe("zolc");
  });

  it("does not end on a dash where the length is cut", () => {
    const slug = slugify(`${"a".repeat(63)} b`);
    expect(slug).toBe("a".repeat(63));
  });
});

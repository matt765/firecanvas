import { describe, expect, it } from "vitest";

import {
  readBlurb,
  readDescription,
  readName,
  readPalette,
} from "@/utils/design-md";

const withTokens = `---
name: Acme-design-analysis
description: "A calm system for tools. It keeps the page quiet."
colors:
  primary: "#FF0000"
  surface: "#00ff00"
  repeat: "#ff0000"
typography:
  body:
    fontFamily: "'Inter Tight', sans-serif"
---

# Acme

The prose mentions #0000ff, which the block above leaves out.
`;

const proseOnly = `# Design System Inspired by Northwind

> A line quoted from somewhere.

Northwind is a generous editorial system built around big type. It uses *warm* neutrals.

Accent is #123456 and the ground is #ABCDEF.
`;

describe("a document with a block of tokens", () => {
  it("drops the file's own label from the name", () => {
    expect(readName(withTokens, "acme")).toBe("Acme");
  });

  it("takes the first sentence of the declared description", () => {
    expect(readDescription(withTokens)).toBe("A calm system for tools.");
  });

  it("reads the palette from the block alone, without repeats", () => {
    expect(readPalette(withTokens)).toEqual(["#ff0000", "#00ff00"]);
  });

  it("drops an inspired or analysis label from the name", () => {
    expect(readName("name: Uber-Inspired\n", "uber")).toBe("Uber");
    expect(readName("name: Al Jazeera Analysis\n", "aljazeera")).toBe(
      "Al Jazeera",
    );
  });

  it("shows a catalog brand as the brand writes it", () => {
    expect(readName("name: Sentri-Inspired-design-analysis\n", "sentry")).toBe(
      "Sentry",
    );
    expect(
      readName("name: Nintendo.com (2001) Analysis\n", "nintendo-2001"),
    ).toBe("Nintendo");
  });
});

describe("the look in a line", () => {
  it("keeps what follows the opening formula", () => {
    const text =
      "description: An analysis of Acme's design language \u2014 a calm canvas with one blue ({colors.primary}) and `#123456` ink.\n";
    expect(readBlurb(text)).toBe(
      "A calm canvas with one blue and #123456 ink.",
    );
  });

  it("drops the marker of a block of lines", () => {
    const text =
      "description: |\n  A photography-first discovery system.\nname: x\n";
    expect(readBlurb(text)).toBe("A photography-first discovery system.");
  });
});

describe("a document of prose alone", () => {
  it("takes the name from the heading", () => {
    expect(readName(proseOnly, "northwind")).toBe("Northwind");
  });

  it("takes the first long paragraph, without headings, quotes or markup", () => {
    expect(readDescription(proseOnly)).toBe(
      "Northwind is a generous editorial system built around big type.",
    );
  });

  it("reads the palette in the order of the text", () => {
    expect(readPalette(proseOnly)).toEqual(["#123456", "#abcdef"]);
  });
});

describe("what is left when a document says little", () => {
  it("falls back to any heading, then to the id", () => {
    expect(readName("# Plain title\n", "fallback")).toBe("Plain title");
    expect(readName("no heading here", "fallback")).toBe("fallback");
  });

  it("has no description without a long paragraph", () => {
    expect(readDescription("# Title\n\nToo short.\n")).toBe("");
  });

  it("stops the palette at eight colours", () => {
    const text = Array.from(
      { length: 12 },
      (_, index) => `#00000${index.toString(16)}`,
    ).join(" ");
    expect(readPalette(text)).toHaveLength(8);
  });

  it("cuts a long description on a space and marks the cut", () => {
    const blurb = readDescription(`description: ${"word ".repeat(80)}\n`);
    expect(blurb.endsWith("…")).toBe(true);
    expect(blurb.length).toBeLessThanOrEqual(171);
  });
});

import { describe, expect, it, vi } from "vitest";

import { readLook } from "@/utils/design-look";
import { renderPreview } from "@/utils/design-preview/render";
import { pickSample } from "@/utils/design-roles";
import { readDesignTokens } from "@/utils/design-tokens";

const FILE = `---
name: Sample
colors:
  canvas: "#ffffff"
  ink: "#111111"
  primary: "#5533ff"
  link: "{colors.primary}"
typography:
  display-lg:
    fontFamily: "Mystery Face, system-ui"
    fontSize: 48px
    fontWeight: 300
  body-md:
    fontFamily: Inter
    fontSize: 16px
rounded:
  md: 8px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: 8px 16px
---

## Overview
`;

describe("reading the tokens of a DESIGN.md", () => {
  it("reads every group and follows a reference", () => {
    const tokens = readDesignTokens(FILE, "test");

    expect(tokens.fromTokens).toBe(true);
    expect(tokens.colors).toContainEqual(["link", "#5533ff"]);
    expect(tokens.typography.map((level) => level.name)).toEqual([
      "display-lg",
      "body-md",
    ]);
    expect(tokens.components[0][1]).toMatchObject({
      backgroundColor: "#5533ff",
      rounded: "8px",
      padding: "8px 16px",
    });
  });

  it("also reads a fenced yaml block inside a section", () => {
    const text =
      '# Title\n\n## Colors\n\n```yaml\ncolors:\n  primary: "#123456"\n```\n';
    expect(readDesignTokens(text, "test").colors).toEqual([
      ["primary", "#123456"],
    ]);
  });

  it("drops a value that could escape the declaration it lands in", () => {
    const text = `---
colors:
  good: "#abcdef"
  bad: "red; background: url(https://example.com/x)"
  sneaky: "rgb(1 2 3)) ; color: red"
typography:
  body:
    fontFamily: "Inter'; } body { color: red"
    fontSize: "16px; color: red"
---
`;
    const tokens = readDesignTokens(text, "test");
    expect(tokens.colors).toEqual([["good", "#abcdef"]]);
    expect(tokens.typography).toEqual([]);
  });

  it("still reads a block whose description holds a colon", () => {
    const text =
      '---\nname: Loose\ndescription: Quiet: one accent, it\'s calm.\ncolors:\n  primary: "#123456"\n---\n';
    const tokens = readDesignTokens(text, "loose");
    expect(tokens.fromTokens).toBe(true);
    expect(tokens.colors).toEqual([["primary", "#123456"]]);
  });

  it("falls back to the colours in the text when the block is broken", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const text =
      '---\ncolors: { primary: "#ff0000"\n  nested: x: y\n---\n\nPrimary #00ff00 here.\n';
    const tokens = readDesignTokens(text, "broken-file");

    expect(tokens.fromTokens).toBe(false);
    expect(tokens.colors).toEqual([
      ["color-1", "#ff0000"],
      ["color-2", "#00ff00"],
    ]);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});

describe("guessing the colour roles", () => {
  it("is sure when the page, text and accent are named", () => {
    const picks = pickSample(readDesignTokens(FILE, "test"));
    expect(picks.confident).toBe(true);
    expect(picks.roles).toMatchObject({
      bg: "#ffffff",
      ink: "#111111",
      primary: "#5533ff",
    });
  });

  it("is not sure when the colours carry no such names", () => {
    const text = `---
colors:
  pebble: "#f4f4f4"
  night: "#0a0a0a"
  flame: "#ff5500"
---
`;
    const picks = pickSample(readDesignTokens(text, "test"));
    expect(picks.confident).toBe(false);
    expect(picks.roles.bg).toBe("#f4f4f4");
    expect(picks.roles.ink).toBe("#0a0a0a");
  });

  it("does not set text in the colour of a dark page", () => {
    const text = `---
colors:
  primary: "#000000"
  ink: "#000000"
  canvas-night: "#000000"
  canvas-light: "#ffffff"
---
`;
    const picks = pickSample(readDesignTokens(text, "test"));
    expect(picks.roles.bg).toBe("#000000");
    expect(picks.roles.ink).toBe("#ffffff");
    expect(picks.roles.primary).toBe("#ffffff");
    expect(picks.confident).toBe(false);
  });

  it("skips a muted colour too faint to read on the page", () => {
    const text = `---
colors:
  canvas: "#ffffff"
  ink: "#111111"
  body: "#3c3c3c"
  body-muted: "#cccccc"
  ink-muted: "#555555"
---
`;
    const picks = pickSample(readDesignTokens(text, "test"));
    expect(picks.roles.muted).toBe("#555555");
    expect(picks.bodyInk).toBe("#3c3c3c");
  });
});

describe("the look a card draws", () => {
  it("reads the page, the button and the family off the tokens", () => {
    const look = readLook(FILE, "test");
    expect(look).toMatchObject({
      bg: "#ffffff",
      button: "#5533ff",
      buttonRadius: "8px",
      family: "sans",
    });
  });

  it("has nothing to draw without colours", () => {
    expect(readLook("# Words only\n", "test")).toBeNull();
  });
});

describe("the preview page", () => {
  it("writes a name with markup in it as text", () => {
    const text = FILE.replace(
      "name: Sample",
      'name: "<script>alert(1)</script>"',
    );
    const html = renderPreview(text, "test", "spec");

    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });

  it("gives a card declared without padding room for its text", () => {
    const text = FILE.replace(
      "components:\n",
      "components:\n  card:\n    padding: 0px\n",
    );
    expect(renderPreview(text, "test", "sample")).toContain("padding: 28px;");
  });

  it("carries no script of its own in either view", () => {
    for (const view of ["sample", "spec"] as const) {
      expect(renderPreview(FILE, "test", view)).not.toMatch(/<script/i);
    }
  });

  it("names a proprietary face that has no substitute", () => {
    const html = renderPreview(FILE, "test", "spec");
    expect(html).toContain("Mystery Face");
    expect(html).toContain("not available, shown in your system font");
  });

  it("says so when the file has nothing to draw", () => {
    const html = renderPreview(
      "# Empty\n\nNo colours at all.\n",
      "test",
      "sample",
    );
    expect(html).toContain("no colours or typography");
  });
});

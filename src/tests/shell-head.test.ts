import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const shell = readFileSync("src/layouts/Shell.astro", "utf8");
const notes = readFileSync("src/components/canvas/NotePopover.astro", "utf8");

const OKLCH_TO_LMS = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
];
const LMS_TO_SRGB = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

const dot = (row: number[], values: number[]): number =>
  row.reduce((sum, weight, index) => sum + weight * values[index], 0);

const channel = (linear: number): string => {
  const value = Math.min(1, Math.max(0, linear));
  const encoded =
    value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(encoded * 255)
    .toString(16)
    .padStart(2, "0");
};

const tokenHex = (file: string, token: string): string => {
  const match = readFileSync(file, "utf8").match(
    new RegExp(`${token}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`),
  );
  if (!match) throw new Error(`${token} not found in ${file}`);
  const [lightness, chroma, hue] = match.slice(1).map(Number);
  const angle = (hue * Math.PI) / 180;
  const lab = [lightness, chroma * Math.cos(angle), chroma * Math.sin(angle)];
  const lms = OKLCH_TO_LMS.map((row) => dot(row, lab) ** 3);
  return `#${LMS_TO_SRGB.map((row) => channel(dot(row, lms))).join("")}`;
};

describe("Shell head", () => {
  it("declares both colour schemes and turns off phone detection", () => {
    expect(shell).toContain(
      '<meta name="color-scheme" content="dark light" />',
    );
    expect(shell).toContain(
      '<meta name="format-detection" content="telephone=no" />',
    );
  });

  it("starts theme-color on the dark header colour", () => {
    expect(shell).toContain(
      `<meta name="theme-color" content="${tokenHex("src/styles/dark.css", "--bg-elev")}" />`,
    );
  });

  it("keeps theme-color on the header colour of the light theme", () => {
    expect(shell).toContain(
      `"${tokenHex("src/styles/light.css", "--bg-elev")}"`,
    );
    expect(shell).toContain('attributeFilter: ["data-theme"]');
  });

  it("says in one sentence that the canvas needs JavaScript", () => {
    expect(shell.match(/<noscript>/g)).toHaveLength(1);
  });
});

describe("note fields", () => {
  it("turn off autocomplete on both", () => {
    expect(notes.match(/autocomplete="off"/g)).toHaveLength(2);
  });
});

describe("404 page", () => {
  const file = "src/pages/404.astro";

  it("exists", () => {
    expect(existsSync(file)).toBe(true);
  });

  it("is built on the shell and links home", () => {
    const page = readFileSync(file, "utf8");
    expect(page).toContain("<Shell");
    expect(page).toContain('href="/"');
  });

  it("answers /api/ and /variant/ without the shell", () => {
    const page = readFileSync(file, "utf8");
    expect(page).toContain('"/api/"');
    expect(page).toContain('"/variant/"');
    expect(page).toContain('"Content-Type": "text/plain; charset=utf-8"');
  });
});

describe("500 page", () => {
  const file = "src/pages/500.astro";

  it("reads the theme choice the shell reads", () => {
    const page = readFileSync(file, "utf8");
    const key = 'localStorage.getItem("firecanvas.theme")';

    expect(shell).toContain(key);
    expect(page).toContain(key);
    expect(page).toContain('document.documentElement.dataset.theme = "light"');
  });

  it("keeps the empty answer for frames and pictures", () => {
    expect(readFileSync(file, "utf8")).toContain(
      "return new Response(null, { status: 500 });",
    );
  });
});

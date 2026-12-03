import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterAll(() => cleanup());

describe("parseViewport", () => {
  const fallback = { width: 1440, height: null };

  it("falls back on a missing or unusable hint", () => {
    expect(projects.parseViewport(null, fallback)).toEqual(fallback);
    expect(projects.parseViewport("wide-ish", fallback)).toEqual(fallback);
    expect(projects.parseViewport("0", fallback)).toEqual(fallback);
    expect(projects.parseViewport("999999", fallback)).toEqual(fallback);
  });

  it("resolves device presets, ignoring case and padding", () => {
    expect(projects.parseViewport("iphone-15-pro", fallback)).toEqual({
      width: 393,
      height: 852,
    });
    expect(projects.parseViewport("  IPAD-PRO-13 ", fallback)).toEqual({
      width: 1024,
      height: 1366,
    });
  });

  it("resolves the class aliases and the labelled presets", () => {
    expect(projects.parseViewport("mobile", fallback)).toEqual({
      width: 393,
      height: 852,
    });
    expect(projects.parseViewport("Tablet", fallback)).toEqual({
      width: 834,
      height: 1210,
    });
    expect(projects.parseViewport("laptop", fallback)).toEqual({
      width: 1280,
      height: 800,
    });
    expect(projects.parseViewport("desktop-wide", fallback)).toEqual({
      width: 1920,
      height: 1080,
    });
  });

  it("accepts explicit dimensions with either separator", () => {
    expect(projects.parseViewport("390x844", fallback)).toEqual({
      width: 390,
      height: 844,
    });
    expect(projects.parseViewport("390×844", fallback)).toEqual({
      width: 390,
      height: 844,
    });
    expect(projects.parseViewport("390 x 844", fallback)).toEqual({
      width: 390,
      height: 844,
    });
  });

  it("treats a bare width as height-free, so the frame can grow", () => {
    expect(projects.parseViewport("1280", fallback)).toEqual({
      width: 1280,
      height: null,
    });
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "falls back on %s, a name from the object prototype",
    (name) => {
      expect(projects.parseViewport(name, fallback)).toEqual(fallback);
    },
  );
});

describe("defaultViewport", () => {
  it("differs per project kind", () => {
    expect(projects.defaultViewport("web")).toEqual({
      width: 1440,
      height: 2200,
    });
    expect(projects.defaultViewport("mobile")).toEqual({
      width: 393,
      height: 852,
    });
  });
});

describe("listVariantsWithMtime", () => {
  it("reads the size a variant declares for itself", async () => {
    const project = makeProject(dir, "sized", projectMeta("sized"));
    writeVariant(project, "phone.html", { viewport: "393x852" });
    writeVariant(project, "preset.html", { viewport: "pixel-8" });
    writeVariant(project, "wide-only.html", { viewport: "1600" });

    const infos = await projects.listVariantsWithMtime("sized");
    const byFile = Object.fromEntries(infos.map((v) => [v.file, v] as const));

    expect(byFile["phone.html"]).toMatchObject({ width: 393, height: 852 });
    expect(byFile["preset.html"]).toMatchObject({ width: 412, height: 915 });
    expect(byFile["wide-only.html"]).toMatchObject({
      width: 1600,
      height: null,
    });
  });

  it("finds the tag whichever order the attributes are in", async () => {
    const project = makeProject(dir, "attr-order", projectMeta("attr-order"));
    writeFileSync(
      path.join(project, "reversed.html"),
      '<!doctype html><html><head><meta content="430x932" name="firecanvas:viewport"></head><body></body></html>',
      "utf8",
    );

    const [info] = await projects.listVariantsWithMtime("attr-order");
    expect(info).toMatchObject({ width: 430, height: 932 });
  });

  it("leaves the height free when a variant declares no size", async () => {
    const project = makeProject(dir, "undeclared", projectMeta("undeclared"));
    writeVariant(project, "plain.html");

    const [info] = await projects.listVariantsWithMtime("undeclared");
    expect(info.width).toBe(1440);
    expect(info.height).toBeNull();
  });

  it("takes the project kind as the width fallback", async () => {
    const project = makeProject(
      dir,
      "mobile-kind",
      projectMeta("mobile-kind", { kind: "mobile" }),
    );
    writeVariant(project, "plain.html");

    const [info] = await projects.listVariantsWithMtime("mobile-kind");
    expect(info.width).toBe(393);
    expect(info.height).toBeNull();
  });

  it("finds a tag further than 4 KB into a long head", async () => {
    const project = makeProject(dir, "long-head", projectMeta("long-head"));
    writeVariant(project, "deep.html", { viewport: "700x400", padHead: 5000 });
    writeVariant(project, "deeper.html", {
      viewport: "393x852",
      padHead: 40000,
    });

    const infos = await projects.listVariantsWithMtime("long-head");
    const byFile = Object.fromEntries(infos.map((i) => [i.file, i] as const));
    expect(byFile["deep.html"]).toMatchObject({ width: 700, height: 400 });
    expect(byFile["deeper.html"]).toMatchObject({ width: 393, height: 852 });
  });

  it("ignores a tag pushed past the head window instead of reading the file", async () => {
    const project = makeProject(dir, "buried", projectMeta("buried"));
    writeVariant(project, "deep.html", { viewport: "393x852", padHead: 70000 });

    const [info] = await projects.listVariantsWithMtime("buried");
    expect(info.width).toBe(1440);
  });

  it("stops at the end of the head when the tag is not in it", async () => {
    const project = makeProject(dir, "after-head", projectMeta("after-head"));
    writeFileSync(
      path.join(project, "body-tag.html"),
      `<!doctype html><html><head><title>t</title></head><body>${"x".repeat(20000)}<meta name="firecanvas:viewport" content="393x852"></body></html>`,
      "utf8",
    );

    const [info] = await projects.listVariantsWithMtime("after-head");
    expect(info.width).toBe(1440);
  });

  it("lists a variant whose extension is in capitals", async () => {
    const project = makeProject(dir, "capitals", projectMeta("capitals"));
    writeVariant(project, "Shout.HTML", { viewport: "393x852" });
    writeVariant(project, "quiet.html");

    const files = (await projects.listVariantsWithMtime("capitals")).map(
      (i) => i.file,
    );
    expect(files).toContain("Shout.HTML");
    expect(files).toContain("quiet.html");
  });

  it("reports a usable modification time", async () => {
    const project = makeProject(dir, "stamped", projectMeta("stamped"));
    writeVariant(project, "one.html");

    const [info] = await projects.listVariantsWithMtime("stamped");
    expect(typeof info.mtime).toBe("number");
    expect(info.mtime).toBeGreaterThan(0);
  });

  it("returns nothing for an unsafe slug", async () => {
    expect(await projects.listVariantsWithMtime("../etc")).toEqual([]);
  });
});

const META = '<meta name="firecanvas:viewport" content="393x852">';

const listOne = async (slug: string, html: string) => {
  const project = makeProject(dir, slug, projectMeta(slug));
  writeFileSync(path.join(project, "one.html"), html, "utf8");
  const [info] = await projects.listVariantsWithMtime(slug);
  return info;
};

describe("where the size tag counts", () => {
  it("skips a commented-out tag", async () => {
    const info = await listOne(
      "commented",
      `<!doctype html><html><head><!-- ${META} --></head><body></body></html>`,
    );

    expect(info.width).toBe(1440);
  });

  it("reads the live tag after a commented-out one", async () => {
    const info = await listOne(
      "commented-first",
      `<!doctype html><html><head><!-- <meta name="firecanvas:viewport" content="700x400"> -->${META}</head><body></body></html>`,
    );

    expect(info).toMatchObject({ width: 393, height: 852 });
  });

  it("skips a comment that runs past the first chunk", async () => {
    const info = await listOne(
      "long-comment",
      `<!doctype html><html><head><!-- ${"x".repeat(20000)} ${META} --></head><body></body></html>`,
    );

    expect(info.width).toBe(1440);
  });

  it("is not stopped by a head end inside a comment", async () => {
    const info = await listOne(
      "comment-head-end",
      `<!doctype html><html><head><!-- </head> -->${META}</head><body></body></html>`,
    );

    expect(info).toMatchObject({ width: 393, height: 852 });
  });

  it("skips a tag in the body, even in the same chunk as the head", async () => {
    const info = await listOne(
      "in-body",
      `<!doctype html><html><head><title>t</title></head><body>${META}</body></html>`,
    );

    expect(info.width).toBe(1440);
  });

  it("still reads a tag placed before a large style", async () => {
    const info = await listOne(
      "before-style",
      `<!doctype html><html><head>${META}<style>${"a{}".repeat(30000)}</style></head><body></body></html>`,
    );

    expect(info).toMatchObject({ width: 393, height: 852 });
  });
});

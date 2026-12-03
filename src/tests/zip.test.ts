import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildZip, crc32 } from "@/utils/zip";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type ZipRoute = (context: {
  params: Record<string, string | undefined>;
}) => Promise<Response>;

interface ReadEntry {
  name: string;
  crc: number;
  data: Buffer;
}

/** Reads an archive back through its central directory, as an unpacker would. */
const readZip = (zip: Buffer): { count: number; entries: ReadEntry[] } => {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  expect(zip.readUInt16LE(end + 8)).toBe(count);
  const centralSize = zip.readUInt32LE(end + 12);
  let at = zip.readUInt32LE(end + 16);
  expect(at + centralSize).toBe(end);

  const entries: ReadEntry[] = [];
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    expect(zip.readUInt16LE(at + 10)).toBe(0);
    const crc = zip.readUInt32LE(at + 16);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);

    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    expect(zip.readUInt32LE(local + 14)).toBe(crc);
    const localName = zip.readUInt16LE(local + 26);
    const localExtra = zip.readUInt16LE(local + 28);
    const start = local + 30 + localName + localExtra;
    entries.push({ name, crc, data: zip.subarray(start, start + size) });

    at += 46 + nameLength;
  }
  return { count, entries };
};

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(Buffer.from("123456789", "ascii"))).toBe(0xcbf43926);
  });

  it("is zero for no data", () => {
    expect(crc32(Buffer.alloc(0))).toBe(0);
  });
});

describe("buildZip", () => {
  it("writes an archive that reads back entry for entry", () => {
    const first = Buffer.from("<!doctype html><p>one</p>", "utf8");
    const second = Buffer.from(
      "<!doctype html><p>dwa \u2013 zażółć</p>",
      "utf8",
    );
    const zip = buildZip([
      { path: "one.html", data: first },
      { path: "two.html", data: second },
    ]);

    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    const { count, entries } = readZip(zip);
    expect(count).toBe(2);
    expect(entries.map((entry) => entry.name)).toEqual([
      "one.html",
      "two.html",
    ]);
    expect(entries[0].data.equals(first)).toBe(true);
    expect(entries[1].data.equals(second)).toBe(true);
    expect(entries[0].crc).toBe(crc32(first));
  });

  it("writes an empty archive as just the end record", () => {
    const zip = buildZip([]);
    expect(zip.length).toBe(22);
    expect(readZip(zip).count).toBe(0);
  });

  it("accepts a folder prefix and refuses paths that leave the archive", () => {
    const data = Buffer.from("x");
    expect(() => buildZip([{ path: "home/index.html", data }])).not.toThrow();
    for (const bad of ["", "/abs.html", "../up.html", "a\\b.html", "a//b"]) {
      expect(() => buildZip([{ path: bad, data }]), bad).toThrow();
    }
  });
});

describe("GET /api/export/[slug]/zip", () => {
  let dir!: string;
  let cleanup!: () => Promise<void>;
  let GET!: ZipRoute;

  beforeAll(async () => {
    ({ dir, cleanup } = await useTempProjects());
    GET = (await import("@/pages/api/export/[slug]/zip"))
      .GET as unknown as ZipRoute;
  });

  afterAll(() => cleanup());

  it("hands over every variant as it is on disk", async () => {
    const project = makeProject(dir, "zipped", projectMeta("zipped"));
    writeVariant(project, "alpha.html", { body: "<h1>100vh</h1>" });
    writeVariant(project, "beta.html");

    const response = await GET({ params: { slug: "zipped" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="zipped.zip"',
    );

    const { count, entries } = readZip(
      Buffer.from(await response.arrayBuffer()),
    );
    expect(count).toBe(2);
    expect(entries.map((entry) => entry.name).sort()).toEqual([
      "alpha.html",
      "beta.html",
    ]);
    const alpha = entries.find((entry) => entry.name === "alpha.html");
    expect(alpha?.data.toString("utf8")).toContain("<h1>100vh</h1>");
  });

  it("answers 400 for an unsafe slug", async () => {
    for (const slug of ["..", "a/b", "Upper", undefined]) {
      const response = await GET({ params: { slug } });
      expect(response.status, String(slug)).toBe(400);
    }
  });

  it("answers 404 for a project that is not there", async () => {
    expect((await GET({ params: { slug: "missing" } })).status).toBe(404);
  });

  it("answers 409 for a project with no variants", async () => {
    makeProject(dir, "empty", projectMeta("empty"));
    expect((await GET({ params: { slug: "empty" } })).status).toBe(409);
  });

  it("carries the variants of every shown page and nothing else", async () => {
    const project = makeProject(
      dir,
      "helpers",
      projectMeta("helpers", {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(project, "home.html");
    writeVariant(path.join(project, "pricing"), "plans.html");
    const files: Record<string, string> = {
      "assets/photo.webp": "photo",
      "assets/fonts/a.woff2": "font",
      "pricing/img/x.png": "x",
      "assets/frame.html": "<p>helper</p>",
      "assets/_private.json": "{}",
      "assets/.hidden": "h",
      "assets/write.1.tmp": "t",
      "_thumbs/a.png": "thumb",
      "_widths.json": "{}",
    };
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
      writeFileSync(path.join(project, name), body, "utf8");
    }

    const response = await GET({ params: { slug: "helpers" } });
    expect(response.status).toBe(200);
    const { entries } = readZip(Buffer.from(await response.arrayBuffer()));
    expect(entries.map((entry) => entry.name).sort()).toEqual([
      "home.html",
      "pricing/plans.html",
    ]);
  });

  it("leaves out a page hidden by pages being off", async () => {
    const project = makeProject(
      dir,
      "hidden-page",
      projectMeta("hidden-page", {
        pages: {
          enabled: false,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );
    writeVariant(project, "home.html");
    writeVariant(path.join(project, "pricing"), "plans.html");
    mkdirSync(path.join(project, "pricing", "img"), { recursive: true });
    writeFileSync(path.join(project, "pricing", "img", "x.png"), "x");
    mkdirSync(path.join(project, "assets"), { recursive: true });
    writeFileSync(path.join(project, "assets", "a.png"), "a");

    const response = await GET({ params: { slug: "hidden-page" } });
    const { entries } = readZip(Buffer.from(await response.arrayBuffer()));
    expect(entries.map((entry) => entry.name).sort()).toEqual(["home.html"]);
  });
});

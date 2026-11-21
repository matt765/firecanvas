import { utimesSync, writeFileSync } from "node:fs";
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
let cache!: typeof import("@/utils/thumb-cache");

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const png = (): Uint8Array => {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 1440);
  view.setUint32(20, 810);
  return bytes;
};

/**
 * A project whose files all carry an old date, the way a moved or copied
 * folder keeps the dates of its originals.
 */
const oldProject = (slug: string): string => {
  const project = makeProject(dir, slug, projectMeta(slug));
  writeVariant(project, "one.html");
  writeFileSync(path.join(project, "_order.json"), '["one.html"]\n', "utf8");
  for (const name of ["one.html", "_order.json", "_meta.json"]) {
    utimesSync(path.join(project, name), minutesAgo(60), minutesAgo(60));
  }
  return project;
};

/** A picture an earlier project of that slug left behind. */
const leftOver = async (slug: string): Promise<string> => {
  const target = cache.thumbFile(slug, "one.html") as string;
  await cache.writeThumb(target, png());
  utimesSync(target, minutesAgo(30), minutesAgo(30));
  return target;
};

const stampOf = async (slug: string): Promise<number> => {
  const cover = await projects.projectCover(slug);
  if (!cover) throw new Error(`${slug} has no cover`);
  return projects.coverStamp(slug, cover.info.mtime, cover.page);
};

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
  cache = await import("@/utils/thumb-cache");
});

afterAll(() => cleanup());

describe("a slug that held another project before", () => {
  it("does not hand its old picture to a project renamed into it", async () => {
    oldProject("moving");
    const target = await leftOver("taken");

    await projects.renameProject("moving", "taken");

    expect(await cache.isFreshThumb(target, await stampOf("taken"))).toBe(
      false,
    );
  });

  it("does not hand its old picture to a copy that reuses it", async () => {
    oldProject("origin");
    const target = await leftOver("origin-copy");

    const copy = await projects.duplicateProject("origin");
    expect(copy?.slug).toBe("origin-copy");
    const copied = path.join(dir, "origin-copy");
    for (const name of ["one.html", "_order.json"]) {
      utimesSync(path.join(copied, name), minutesAgo(60), minutesAgo(60));
    }

    expect(await cache.isFreshThumb(target, await stampOf("origin-copy"))).toBe(
      false,
    );
  });

  it("keeps a picture taken after the project last changed", async () => {
    oldProject("settled");
    const target = await leftOver("settled");

    expect(await cache.isFreshThumb(target, await stampOf("settled"))).toBe(
      true,
    );
  });
});

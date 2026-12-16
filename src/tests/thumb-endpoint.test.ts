import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
} from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

/** The page's own browser draws, so a miss stays a miss. */
vi.mock("@/utils/browser-shot", async (original) => ({
  ...(await original<typeof import("@/utils/browser-shot")>()),
  serverShotsEnabled: () => false,
}));

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let save!: Route;
let read!: Route;
let cache!: typeof import("@/utils/thumb-cache");
let projects!: typeof import("@/utils/projects");

/**
 * The eight bytes every PNG starts with, then a header carrying the size - the
 * shape check reads it from there, so a stand-in has to declare one.
 */
const png = (size = 64, width = 1440, height = 810): Uint8Array => {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  if (size >= 24) {
    view.setUint32(16, width);
    view.setUint32(20, height);
  }
  return bytes;
};

const post = (
  slug: string,
  body: Uint8Array,
  file?: string,
  width?: number,
): Promise<Response> => {
  const url = new URL(`http://localhost/api/thumb/${slug}`);
  if (file) url.searchParams.set("file", file);
  if (width !== undefined) url.searchParams.set("width", String(width));
  return save({
    params: { slug },
    request: new Request(url, {
      method: "POST",
      body: body.buffer as ArrayBuffer,
    }),
    url,
  });
};

const get = (slug: string, query = ""): Promise<Response> => {
  const url = new URL(`http://localhost/thumb/${slug}.png${query}`);
  return read({
    params: { slug },
    request: new Request(url),
    url,
  });
};

beforeAll(async () => {
  const temp = await useTempProjects();
  dir = temp.dir;
  cleanup = temp.cleanup;
  cache = await import("@/utils/thumb-cache");
  projects = await import("@/utils/projects");
  save = (await import("@/pages/api/thumb/[slug]")).POST as Route;
  read = (await import("@/pages/thumb/[slug].png")).GET as Route;
});

afterAll(async () => {
  await cleanup();
});

describe("saving a thumbnail the page drew", () => {
  it("keeps a PNG and serves it back", async () => {
    const project = makeProject(dir, "kept", projectMeta("kept"));
    writeVariant(project, "one.html");

    const saved = await post("kept", png());
    expect(saved.status).toBe(204);

    const target = cache.thumbFile("kept", "one.html");
    expect(target).not.toBeNull();
    expect(existsSync(target as string)).toBe(true);

    const served = await get("kept");
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(png());
  });

  it("files the picture under the variant it shows, not the project", async () => {
    const project = makeProject(dir, "cover", projectMeta("cover"));
    writeVariant(project, "a-first.html");
    writeVariant(project, "b-second.html");

    await post("cover", png());

    /** The cover is the first variant, so the other name must stay untouched. */
    expect(existsSync(cache.thumbFile("cover", "a-first.html") as string)).toBe(
      true,
    );
    expect(
      existsSync(cache.thumbFile("cover", "b-second.html") as string),
    ).toBe(false);
  });

  it("turns away anything that is not a PNG", async () => {
    const project = makeProject(dir, "notpng", projectMeta("notpng"));
    writeVariant(project, "one.html");

    const response = await post(
      "notpng",
      new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]),
    );
    expect(response.status).toBe(415);
    expect(existsSync(cache.thumbFile("notpng", "one.html") as string)).toBe(
      false,
    );
  });

  it("turns away an empty body", async () => {
    const project = makeProject(dir, "empty", projectMeta("empty"));
    writeVariant(project, "one.html");

    const response = await post("empty", new Uint8Array(0));
    expect(response.status).toBe(400);
  });

  it("turns away a picture larger than a card could need", async () => {
    const project = makeProject(dir, "huge", projectMeta("huge"));
    writeVariant(project, "one.html");

    const response = await post("huge", png(cache.MAX_THUMB_BYTES + 1));
    expect(response.status).toBe(413);
    expect(existsSync(cache.thumbFile("huge", "one.html") as string)).toBe(
      false,
    );
  });

  it("rejects a malformed slug", async () => {
    const response = await post("../escape", png());
    expect(response.status).toBe(400);
  });

  it("rejects a project with no variants", async () => {
    makeProject(dir, "bare", projectMeta("bare"));
    const response = await post("bare", png());
    expect(response.status).toBe(409);
  });

  it("drops a picture whose variant stopped being the cover", async () => {
    const project = makeProject(dir, "moved", projectMeta("moved"));
    writeVariant(project, "a-cover.html");
    writeVariant(project, "b-other.html");

    /** Drawn from the second variant, which is not what the card shows. */
    const response = await post("moved", png(), "b-other.html");
    expect(response.status).toBe(409);

    expect(existsSync(cache.thumbFile("moved", "a-cover.html") as string)).toBe(
      false,
    );
    expect(existsSync(cache.thumbFile("moved", "b-other.html") as string)).toBe(
      false,
    );
  });

  it("drops a picture drawn at a width the card no longer shows", async () => {
    const project = makeProject(dir, "rewidth", projectMeta("rewidth"));
    writeVariant(project, "one.html");
    await projects.setVariantWidth("rewidth", "one.html", 393);

    /** Drawn by a page that loaded before the width was changed. */
    const stale = await post("rewidth", png(), "one.html", 1440);
    expect(stale.status).toBe(409);

    const fresh = await post("rewidth", png(), "one.html", 393);
    expect(fresh.status).toBe(204);
  });

  it("keeps a picture that names the current cover", async () => {
    const project = makeProject(dir, "named", projectMeta("named"));
    writeVariant(project, "a-cover.html");
    writeVariant(project, "b-other.html");

    const response = await post("named", png(), "a-cover.html");
    expect(response.status).toBe(204);
    expect(existsSync(cache.thumbFile("named", "a-cover.html") as string)).toBe(
      true,
    );
  });

  it("leaves a picture that is already there alone", async () => {
    const project = makeProject(dir, "twice", projectMeta("twice"));
    writeVariant(project, "one.html");

    await post("twice", png(64));
    const target = cache.thumbFile("twice", "one.html") as string;
    const first = statSync(target).size;

    const second = await post("twice", png(128));
    expect(second.status).toBe(204);
    expect(statSync(target).size).toBe(first);
  });
});

describe("serving a thumbnail", () => {
  it("reports a miss when nothing was drawn yet", async () => {
    const project = makeProject(dir, "nothing", projectMeta("nothing"));
    writeVariant(project, "one.html");

    const response = await get("nothing");
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("reports a miss when the picture is the wrong shape for the card", async () => {
    const project = makeProject(dir, "shape", projectMeta("shape"));
    writeVariant(project, "one.html");
    await post("shape", png());

    const target = cache.thumbFile("shape", "one.html") as string;
    /** A landscape picture answers a page-width card and not a phone-width one. */
    expect(await cache.isFreshThumb(target, 0, false)).toBe(true);
    expect(await cache.isFreshThumb(target, 0, true)).toBe(false);

    /** And the other way round, once a phone-shaped one is saved over it. */
    await cache.writeThumb(target, png(64, 393, 852));
    expect(await cache.isFreshThumb(target, 0, true)).toBe(true);
    expect(await cache.isFreshThumb(target, 0, false)).toBe(false);
  });

  it("keeps a landscape picture of a narrow variant declared wider than tall", async () => {
    const project = makeProject(dir, "narrow-wide", projectMeta("narrow-wide"));
    writeVariant(project, "one.html", { viewport: "700x400" });

    const saved = await post("narrow-wide", png(64, 700, 400), "one.html", 700);
    expect(saved.status).toBe(204);
    expect((await get("narrow-wide")).status).toBe(200);

    expect(cache.expectsPortrait(700, 400)).toBe(false);
    expect(cache.expectsPortrait(393, 852)).toBe(true);
    expect(cache.expectsPortrait(393, null)).toBe(true);
    expect(cache.expectsPortrait(1440, 3000)).toBe(false);
  });

  it("drops a picture drawn from a cover file that has been saved since", async () => {
    const project = makeProject(dir, "resaved", projectMeta("resaved"));
    const variant = writeVariant(project, "one.html");
    const drawnFrom = Math.trunc(statSync(variant).mtimeMs);

    /** The variant saved again while the page was still drawing it. */
    const later = new Date(Date.now() + 60_000);
    utimesSync(variant, later, later);

    const url = new URL("http://localhost/api/thumb/resaved");
    url.searchParams.set("file", "one.html");
    url.searchParams.set("mtime", String(drawnFrom));
    const stale = await save({
      params: { slug: "resaved" },
      request: new Request(url, {
        method: "POST",
        body: png().buffer as ArrayBuffer,
      }),
      url,
    });
    expect(stale.status).toBe(409);
    expect(existsSync(cache.thumbFile("resaved", "one.html") as string)).toBe(
      false,
    );

    url.searchParams.set(
      "mtime",
      String(Math.trunc(statSync(variant).mtimeMs)),
    );
    const fresh = await save({
      params: { slug: "resaved" },
      request: new Request(url, {
        method: "POST",
        body: png().buffer as ArrayBuffer,
      }),
      url,
    });
    expect(fresh.status).toBe(204);
  });

  it("reports a miss once the variant is newer than the picture", async () => {
    const project = makeProject(dir, "stale", projectMeta("stale"));
    const variant = writeVariant(project, "one.html");
    await post("stale", png());
    expect((await get("stale")).status).toBe(200);

    /** A variant saved again after the picture was taken. */
    const later = new Date(Date.now() + 60_000);
    utimesSync(variant, later, later);

    expect((await get("stale")).status).toBe(404);
  });

  it("lets a versioned address be kept, and an unversioned one revalidate", async () => {
    const project = makeProject(dir, "cached", projectMeta("cached"));
    writeVariant(project, "one.html");
    await post("cached", png());

    expect(
      (await get("cached", "?v=123")).headers.get("Cache-Control"),
    ).toContain("immutable");
    expect((await get("cached")).headers.get("Cache-Control")).toBe("no-cache");
  });

  it("never reaches outside the projects directory", async () => {
    const response = await get("..%2F..%2Fetc");
    expect(response.status).toBe(404);
  });
});

describe("where pictures are filed", () => {
  it("keeps them out of the project listing", () => {
    const target = cache.thumbFile("anywhere", "one.html") as string;
    expect(path.basename(path.dirname(target))).toBe("_thumbs");
  });

  it("refuses a malformed slug", () => {
    expect(cache.thumbFile("../escape", "one.html")).toBeNull();
    expect(cache.thumbFile("Upper", "one.html")).toBeNull();
  });

  it("writes without leaving a temporary file behind", async () => {
    const project = makeProject(dir, "clean", projectMeta("clean"));
    writeVariant(project, "one.html");
    const target = cache.thumbFile("clean", "one.html") as string;

    await cache.writeThumb(target, png());

    expect(readFileSync(target).length).toBe(64);
    expect(
      readdirSync(path.dirname(target)).filter((name) => name.endsWith(".tmp")),
    ).toEqual([]);
  });
});

describe("a cover from another page", () => {
  const paged = (slug: string) =>
    makeProject(
      dir,
      slug,
      projectMeta(slug, {
        pages: {
          enabled: true,
          rootName: "Home",
          list: [{ dir: "pricing", name: "Pricing" }],
        },
      }),
    );

  it("is filed under its path inside the project", async () => {
    const project = paged("paged-cover");
    writeVariant(path.join(project, "pricing"), "x.html");

    expect((await post("paged-cover", png(), "x.html")).status).toBe(409);
    expect((await post("paged-cover", png(), "pricing/x.html")).status).toBe(
      204,
    );

    const target = cache.thumbFile("paged-cover", "pricing/x.html") as string;
    expect(existsSync(target)).toBe(true);
    expect(existsSync(cache.thumbFile("paged-cover", "x.html") as string)).toBe(
      false,
    );

    const served = await get("paged-cover");
    expect(served.status).toBe(200);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(png());
  });

  it("goes stale when the page's own width changes", async () => {
    const project = paged("paged-width");
    writeVariant(path.join(project, "pricing"), "x.html");
    await post("paged-width", png(), "pricing/x.html");
    expect((await get("paged-width")).status).toBe(200);

    /** Dated in the past, so the width change is always later than the picture. */
    const old = new Date("2020-01-01T00:00:00.000Z");
    utimesSync(
      cache.thumbFile("paged-width", "pricing/x.html") as string,
      old,
      old,
    );
    await projects.setVariantWidth("paged-width", "x.html", 1200, "pricing");
    expect((await get("paged-width")).status).toBe(404);
  });
});

describe("deleting a project", () => {
  it("removes its pictures and leaves those of a similar slug", async () => {
    const { DELETE } = await import("@/pages/api/projects/[slug]");
    for (const slug of ["landing", "landing-2"]) {
      writeVariant(makeProject(dir, slug, projectMeta(slug)), "one.html");
    }
    const gone = cache.thumbFile("landing", "one.html") as string;
    const kept = cache.thumbFile("landing-2", "one.html") as string;
    await cache.writeThumb(gone, png());
    await cache.writeThumb(kept, png());

    const response = await (
      DELETE as unknown as (context: {
        params: Record<string, string | undefined>;
      }) => Promise<Response>
    )({ params: { slug: "landing" } });

    expect(response.status).toBe(204);
    expect(existsSync(gone)).toBe(false);
    expect(existsSync(kept)).toBe(true);
  });
});

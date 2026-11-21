import { createHash } from "node:crypto";
import path from "node:path";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

const shot = vi.hoisted(() => ({ shoot: vi.fn() }));

vi.mock("@/utils/browser-shot", async (original) => ({
  ...(await original<typeof import("@/utils/browser-shot")>()),
  serverShotsEnabled: () => true,
  shoot: shot.shoot,
}));

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
  url: URL;
  cookies: { get: (name: string) => undefined };
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let read!: Route;
let cache!: typeof import("@/utils/thumb-cache");

const get = (slug: string, site: string): Promise<Response> => {
  const url = new URL(`http://localhost/thumb/${slug}.png`);
  return read({
    params: { slug },
    request: new Request(url, { headers: { "Sec-Fetch-Site": site } }),
    url,
    cookies: { get: () => undefined },
  });
};

const draw = async (slug: string, viewport: string): Promise<unknown[]> => {
  writeVariant(makeProject(dir, slug, projectMeta(slug)), "a.html", {
    viewport,
  });
  const url = new URL(`http://localhost/thumb/${slug}.png`);
  await read({
    params: { slug },
    request: new Request(url),
    url,
    cookies: { get: () => undefined },
  });
  return shot.shoot.mock.calls[0] as unknown[];
};

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  read = (await import("@/pages/thumb/[slug].png")).GET as unknown as Route;
  cache = await import("@/utils/thumb-cache");
});

afterAll(() => cleanup());

beforeEach(() => {
  shot.shoot.mockReset();
  shot.shoot.mockResolvedValue(null);
});

describe("a thumbnail asked for by another site", () => {
  it.each(["cross-site", "same-site"])(
    "starts no browser for a %s request",
    async (site) => {
      const slug = `foreign-${site}`;
      writeVariant(makeProject(dir, slug, projectMeta(slug)), "a.html");

      expect((await get(slug, site)).status).toBe(404);
      expect(shot.shoot).not.toHaveBeenCalled();
    },
  );

  it("still draws for the app itself", async () => {
    writeVariant(makeProject(dir, "own", projectMeta("own")), "a.html");

    await get("own", "same-origin");

    expect(shot.shoot).toHaveBeenCalledOnce();
  });
});

describe("the picture of a phone", () => {
  it("is asked for at its own screen, which the window cannot go down to", async () => {
    const [address, width, height] = await draw("phone", "393x852");

    expect(address).toBe("http://localhost/variant/phone/a.html?vw=393&vh=852");
    expect([width, height]).toEqual([393, 852]);
  });

  it("is not looked for under the name of the cropped one", () => {
    expect(cache.thumbFile("a", "x.html", 393)).not.toBe(
      cache.thumbFile("a", "x.html"),
    );
  });

  it("gets an address no browser has kept the cropped one under", () => {
    expect(cache.thumbVersion(1000, 393)).not.toBe(1000);
  });
});

describe("the picture of a page", () => {
  it("is a photograph of a window", async () => {
    const [address, width, height] = await draw("page", "1440x900");

    expect(address).toBe("http://localhost/variant/page/a.html");
    expect([width, height]).toEqual([1440, 810]);
  });

  it("uses the file and the address of a picture drawn without a width", () => {
    const stamp = createHash("sha1").update("x.html").digest("hex").slice(0, 8);

    expect(path.basename(cache.thumbFile("a", "x.html", 1440) as string)).toBe(
      `a-${stamp}.png`,
    );
    expect(cache.thumbFile("a", "x.html", 800)).toBe(
      cache.thumbFile("a", "x.html"),
    );
    expect(cache.thumbVersion(1000, 1440)).toBe(1000);
  });
});

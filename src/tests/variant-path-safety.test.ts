import { existsSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

/** A network path is answered here, so a failing test never reaches the network. */
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync: vi.fn((file: string) =>
      file.startsWith("\\\\") ? false : actual.existsSync(file),
    ),
  };
});

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let GET!: Route;

const get = (slug: string, address: string): Promise<Response> =>
  GET({
    params: { slug, file: undefined },
    request: new Request(`http://localhost/variant/${slug}/${address}`),
  });

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  writeVariant(makeProject(dir, "safe", projectMeta("safe")), "page.html");
  writeVariant(makeProject(dir, "safe-too"), "secret.html");
  const mod = await import("@/pages/variant/[slug]/[...file]");
  GET = mod.GET as unknown as Route;
});

beforeEach(() => {
  vi.mocked(existsSync).mockClear();
});

afterAll(() => cleanup());

it.each([
  ["an encoded network path", "%5C%5C192.0.2.1%5Cshare%5Cpage"],
  ["a network path in plain slashes", "//192.0.2.1/share/page"],
  ["an encoded way up", "..%5Csafe-too%5Csecret"],
  ["an encoded root path", "%5Coutside"],
])("does not touch the disk outside the project for %s", async (_, address) => {
  const root = path.join(dir, "safe") + path.sep;

  expect((await get("safe", address)).status).toBe(404);

  const outside = vi
    .mocked(existsSync)
    .mock.calls.map(([file]) => String(file))
    .filter((file) => !file.startsWith(root));
  expect(outside).toEqual([]);
});

it("still finds a variant asked for without its extension", async () => {
  expect((await get("safe", "page")).status).toBe(200);
});

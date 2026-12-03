import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Route = (context: {
  params: Record<string, string | undefined>;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let GET!: Route;

const pages = (enabled: boolean) => ({
  enabled,
  rootName: "Start",
  list: [
    { dir: "pricing", name: "Pricing" },
    { dir: "checkout", name: "Checkout" },
  ],
});

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  GET = (await import("@/pages/api/projects/[slug]/pages"))
    .GET as unknown as Route;

  const shop = makeProject(
    dir,
    "shop",
    projectMeta("shop", { pages: pages(true) }),
  );
  writeVariant(shop, "home.html");
  writeVariant(path.join(shop, "pricing"), "cards.html");
  writeVariant(path.join(shop, "pricing"), "table.html");

  const off = makeProject(
    dir,
    "shop-off",
    projectMeta("shop-off", { pages: pages(false) }),
  );
  writeVariant(off, "home.html");
  writeVariant(path.join(off, "pricing"), "cards.html");

  const single = makeProject(
    dir,
    "shop-single",
    projectMeta("shop-single", { layout: "single", pages: pages(true) }),
  );
  writeVariant(single, "home.html");
  writeVariant(path.join(single, "pricing"), "cards.html");
});

afterAll(() => cleanup());

const tabsOf = async (slug: string) => {
  const response = await GET({ params: { slug } });
  expect(response.status).toBe(200);
  return ((await response.json()) as { tabs: unknown }).tabs;
};

describe("GET /api/projects/[slug]/pages", () => {
  it("lists the shown pages, root first, with how many variants each holds", async () => {
    await expect(tabsOf("shop")).resolves.toEqual([
      { dir: "", name: "Start", count: 1 },
      { dir: "pricing", name: "Pricing", count: 2 },
      { dir: "checkout", name: "Checkout", count: 0 },
    ]);
  });

  it("lists the root page alone with pages off, and every page in the single layout", async () => {
    await expect(tabsOf("shop-off")).resolves.toEqual([
      { dir: "", name: "Start", count: 1 },
    ]);
    await expect(tabsOf("shop-single")).resolves.toEqual([
      { dir: "", name: "Start", count: 1 },
      { dir: "pricing", name: "Pricing", count: 1 },
      { dir: "checkout", name: "Checkout", count: 0 },
    ]);
  });

  it("answers 400 for a bad slug and 404 for a missing project", async () => {
    expect((await GET({ params: { slug: "a..b" } })).status).toBe(400);
    expect((await GET({ params: { slug: "missing" } })).status).toBe(404);
  });
});

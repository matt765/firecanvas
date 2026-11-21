import { readFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { methodNotAllowed } from "@/utils/http";

import {
  makeProject,
  projectMeta,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Route = (context: {
  params: Record<string, string | undefined>;
  request: Request;
}) => Promise<Response>;

let dir!: string;
let cleanup!: () => Promise<void>;
let layout!: Route;
let designSystem!: Route;
let width!: Route;

beforeAll(async () => {
  ({ dir, cleanup } = await useTempProjects());
  layout = (await import("@/pages/api/projects/[slug]/layout"))
    .PUT as unknown as Route;
  designSystem = (await import("@/pages/api/projects/[slug]/design-system"))
    .PUT as unknown as Route;
  width = (await import("@/pages/api/projects/[slug]/width"))
    .PUT as unknown as Route;
});

afterAll(() => cleanup());

const put = (route: Route, slug: string, body: unknown): Promise<Response> =>
  route({
    params: { slug },
    request: new Request("http://localhost/api", {
      method: "PUT",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  });

const metaOf = (slug: string) =>
  JSON.parse(readFileSync(path.join(dir, slug, "_meta.json"), "utf8"));

describe("PUT /api/projects/[slug]/layout", () => {
  it("saves the layout and answers with it", async () => {
    makeProject(dir, "laid", projectMeta("laid"));
    const response = await put(layout, "laid", { layout: "single" });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ layout: "single" });
    expect(metaOf("laid").layout).toBe("single");
  });

  it("refuses a layout it does not know, or a broken body", async () => {
    makeProject(dir, "laid-bad", projectMeta("laid-bad"));

    expect((await put(layout, "laid-bad", { layout: "grid" })).status).toBe(
      400,
    );
    expect((await put(layout, "laid-bad", "{ not json")).status).toBe(400);
    expect(metaOf("laid-bad").layout).toBe("canvas");
  });

  it("answers 400 for a bad slug and 404 for a missing project", async () => {
    expect((await put(layout, "../up", { layout: "single" })).status).toBe(400);
    expect((await put(layout, "ghost", { layout: "single" })).status).toBe(404);
  });
});

describe("PUT /api/projects/[slug]/design-system", () => {
  it("refuses a body with no id and an id outside the catalog", async () => {
    makeProject(dir, "styled-bad", projectMeta("styled-bad"));

    expect((await put(designSystem, "styled-bad", {})).status).toBe(400);
    expect((await put(designSystem, "styled-bad", { id: 1 })).status).toBe(400);
    expect(
      (await put(designSystem, "styled-bad", { id: "no-such-system" })).status,
    ).toBe(404);
    expect(metaOf("styled-bad").designSystem).toBeUndefined();
  });

  it("clears the choice with null", async () => {
    makeProject(
      dir,
      "styled-off",
      projectMeta("styled-off", { designSystem: "anything" }),
    );
    const response = await put(designSystem, "styled-off", { id: null });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ designSystem: null });
  });

  it("answers 400 for a bad slug and 404 for a missing project", async () => {
    expect((await put(designSystem, "../up", { id: null })).status).toBe(400);
    expect((await put(designSystem, "ghost", { id: null })).status).toBe(404);
  });
});

describe("PUT /api/projects/[slug]/width", () => {
  it.each([0, 200, 4000])("accepts a width of %s", async (value) => {
    const slug = `wide-${value}`;
    writeVariant(makeProject(dir, slug, projectMeta(slug)), "a.html");
    const response = await put(width, slug, { all: true, width: value });

    expect(response.status).toBe(204);
  });

  it.each([-1, 199, 4001])("refuses a width of %s", async (value) => {
    writeVariant(makeProject(dir, "narrow", projectMeta("narrow")), "a.html");

    expect(
      (await put(width, "narrow", { all: true, width: value })).status,
    ).toBe(400);
    expect(
      (await put(width, "narrow", { file: "a.html", width: value })).status,
    ).toBe(400);
  });

  it("asks for a number when setting every variant", async () => {
    makeProject(dir, "no-width", projectMeta("no-width"));

    expect(
      (await put(width, "no-width", { all: true, width: "wide" })).status,
    ).toBe(400);
  });

  it("answers 404 for every variant of a missing project", async () => {
    expect((await put(width, "ghost", { all: true, width: 0 })).status).toBe(
      404,
    );
  });
});

describe("methodNotAllowed", () => {
  const context = (method: string) =>
    ({
      request: new Request("http://localhost/api", { method }),
    }) as Parameters<ReturnType<typeof methodNotAllowed>>[0];

  it("answers 405 and names what is allowed", async () => {
    const response = await methodNotAllowed(["PUT"])(context("POST"));

    expect((response as Response).status).toBe(405);
    expect((response as Response).headers.get("Allow")).toBe("PUT");
  });

  it("hands HEAD to GET and lists it", async () => {
    const route = methodNotAllowed(
      ["GET"],
      () => new Response("from get", { status: 200 }),
    );

    expect(((await route(context("HEAD"))) as Response).status).toBe(200);
    const refused = (await route(context("POST"))) as Response;
    expect(refused.status).toBe(405);
    expect(refused.headers.get("Allow")).toBe("GET, HEAD");
  });
});

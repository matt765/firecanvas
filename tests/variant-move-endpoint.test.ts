import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  makeProject,
  projectMeta,
  type ProjectsModule,
  useTempProjects,
  writeVariant,
} from "./helpers";

type Route = (context: {
  params: Record<string, string>;
  request: Request;
  url: URL;
}) => Promise<Response>;

const PAGES = {
  enabled: true,
  rootName: "Home",
  list: [
    { dir: "about", name: "About" },
    { dir: "contact", name: "Contact" },
  ],
};

const note = (id: string, file: string) => ({
  id,
  file,
  x: 1,
  y: 2,
  width: 100,
  text: `Note ${id}`,
  anchor: null,
  done: false,
  createdAt: "2026-01-01T00:00:00.000Z",
});

let dir!: string;
let cleanup!: () => Promise<void>;
let projects!: ProjectsModule;
let move!: { POST: Route; ALL: Route };
let serial = 0;

const readJson = (...parts: string[]): unknown =>
  JSON.parse(readFileSync(path.join(...parts), "utf8"));

const send = (
  slug: string,
  file: string,
  body: unknown,
  page = "",
  method = "POST",
): Promise<Response> => {
  const query = new URLSearchParams({ file });
  if (page) query.set("page", page);
  const url = new URL(`http://localhost/api/variants/${slug}/move?${query}`);
  const request = new Request(url, {
    method,
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
  const route = method === "POST" ? move.POST : move.ALL;
  return route({ params: { slug }, request, url });
};

/** A project of three pages: a, b and c at the root, x and y on `about`. */
const seed = (): { slug: string; root: string; about: string } => {
  const slug = `move-${++serial}`;
  const root = makeProject(dir, slug, projectMeta(slug, { pages: PAGES }));
  const about = path.join(root, "about");
  mkdirSync(about);
  mkdirSync(path.join(root, "contact"));
  for (const name of ["a.html", "b.html", "c.html"]) writeVariant(root, name);
  for (const name of ["x.html", "y.html"]) writeVariant(about, name);
  writeFileSync(
    path.join(root, "_order.json"),
    JSON.stringify(["c.html", "b.html", "a.html"]),
  );
  writeFileSync(
    path.join(about, "_order.json"),
    JSON.stringify(["y.html", "x.html"]),
  );
  return { slug, root, about };
};

beforeAll(async () => {
  const temp = await useTempProjects();
  dir = temp.dir;
  cleanup = temp.cleanup;
  projects = temp.projects;
  move = (await import("@/pages/api/variants/[slug]/move")) as unknown as {
    POST: Route;
    ALL: Route;
  };
});

afterAll(async () => {
  await cleanup();
});

describe("POST /api/variants/[slug]/move", () => {
  let project: ReturnType<typeof seed>;

  beforeEach(() => {
    project = seed();
  });

  it("moves the file and puts it last on the new page", async () => {
    const { slug, root, about } = project;
    const response = await send(slug, "b.html", { to: "about" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ file: "b.html" });
    expect(existsSync(path.join(root, "b.html"))).toBe(false);
    expect(existsSync(path.join(about, "b.html"))).toBe(true);
    expect(await projects.listVariants(slug)).toEqual(["c.html", "a.html"]);
    expect(await projects.listVariants(slug, "about")).toEqual([
      "y.html",
      "x.html",
      "b.html",
    ]);
  });

  it("moves back to the root page", async () => {
    const { slug, root, about } = project;
    const response = await send(slug, "x.html", { to: "" }, "about");

    expect(response.status).toBe(200);
    expect(existsSync(path.join(about, "x.html"))).toBe(false);
    expect(existsSync(path.join(root, "x.html"))).toBe(true);
    expect(await projects.listVariants(slug)).toEqual([
      "c.html",
      "b.html",
      "a.html",
      "x.html",
    ]);
  });

  it("keeps a target page's own files ahead when it has no order yet", async () => {
    const { slug, root } = project;
    const contact = path.join(root, "contact");
    writeVariant(contact, "p.html");
    writeVariant(contact, "q.html");

    await send(slug, "a.html", { to: "contact" });

    expect((await projects.listVariants(slug, "contact")).at(-1)).toBe(
      "a.html",
    );
  });

  it("takes the notes and the width along", async () => {
    const { slug, root, about } = project;
    writeFileSync(
      path.join(root, "_notes.json"),
      JSON.stringify({
        version: 1,
        notes: [note("n1", "b.html"), note("n2", "a.html")],
      }),
    );
    writeFileSync(
      path.join(about, "_notes.json"),
      JSON.stringify({ version: 1, notes: [note("n3", "x.html")] }),
    );
    writeFileSync(
      path.join(root, "_widths.json"),
      JSON.stringify({ "b.html": 900, "a.html": 500 }),
    );

    await send(slug, "b.html", { to: "about" });

    const source = readJson(root, "_notes.json") as { notes: { id: string }[] };
    const target = readJson(about, "_notes.json") as {
      notes: { id: string; file: string }[];
    };
    expect(source.notes.map((entry) => entry.id)).toEqual(["n2"]);
    expect(target.notes.map((entry) => entry.id)).toEqual(["n3", "n1"]);
    expect(target.notes[1].file).toBe("b.html");
    expect(readJson(root, "_widths.json")).toEqual({ "a.html": 500 });
    expect(readJson(about, "_widths.json")).toEqual({ "b.html": 900 });
  });

  it("refuses a taken name and changes nothing", async () => {
    const { slug, root, about } = project;
    const original = writeVariant(root, "x.html", { body: "<p>root</p>" });
    const before = readFileSync(path.join(about, "x.html"), "utf8");
    writeFileSync(
      path.join(root, "_widths.json"),
      JSON.stringify({ "x.html": 900 }),
    );

    const response = await send(slug, "x.html", { to: "about" });

    expect(response.status).toBe(409);
    expect(await response.text()).toContain('"x.html"');
    expect(readFileSync(path.join(about, "x.html"), "utf8")).toBe(before);
    expect(readFileSync(original, "utf8")).toContain("<p>root</p>");
    expect(readJson(root, "_widths.json")).toEqual({ "x.html": 900 });
    expect(existsSync(path.join(about, "_widths.json"))).toBe(false);
  });

  it("refuses the page the variant is on", async () => {
    const { slug, root } = project;
    const response = await send(slug, "a.html", { to: "" });

    expect(response.status).toBe(409);
    expect(existsSync(path.join(root, "a.html"))).toBe(true);
  });

  it("does not hang when two moves cross", async () => {
    const { slug, root, about } = project;
    const responses = await Promise.all([
      send(slug, "a.html", { to: "about" }),
      send(slug, "x.html", { to: "" }, "about"),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(existsSync(path.join(about, "a.html"))).toBe(true);
    expect(existsSync(path.join(root, "x.html"))).toBe(true);
  });

  it("answers 404 for a page or a variant that is not there", async () => {
    const { slug } = project;

    expect((await send(slug, "a.html", { to: "nowhere" })).status).toBe(404);
    expect(
      (await send(slug, "a.html", { to: "about" }, "nowhere")).status,
    ).toBe(404);
    expect((await send(slug, "gone.html", { to: "about" })).status).toBe(404);
  });

  it("answers 400 for a request it cannot read", async () => {
    const { slug } = project;

    expect((await send(slug, "a.html", {})).status).toBe(400);
    expect((await send(slug, "a.html", { to: 3 })).status).toBe(400);
    expect((await send(slug, "../a.html", { to: "about" })).status).toBe(400);
    expect((await send("Bad Slug", "a.html", { to: "about" })).status).toBe(
      400,
    );
  });

  it("refuses a registered page whose folder is gone", async () => {
    const slug = `move-${++serial}`;
    const root = makeProject(dir, slug, projectMeta(slug, { pages: PAGES }));
    writeVariant(root, "a.html");

    const response = await send(slug, "a.html", { to: "about" });

    expect(response.status).toBe(409);
    expect(existsSync(path.join(root, "a.html"))).toBe(true);
  });

  it("answers 405 to any other method", async () => {
    const response = await send(project.slug, "a.html", {}, "", "GET");

    expect(response.status).toBe(405);
  });
});

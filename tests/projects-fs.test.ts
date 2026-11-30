import { existsSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  makeProject,
  PROJECT_FILE,
  projectMeta,
  type ProjectsModule,
  readProjectFile,
  trashFolders,
  useTempProjects,
  writeVariant,
  writeVariantsInTurn,
} from "./helpers";

let dir!: string;
let projects!: ProjectsModule;
let cleanup!: () => Promise<void>;

beforeAll(async () => {
  ({ dir, projects, cleanup } = await useTempProjects());
});

afterAll(() => cleanup());

describe("createProject", () => {
  it("writes _project.json for a new project", async () => {
    const meta = await projects.createProject({
      slug: "fresh",
      name: "Fresh",
      kind: "web",
      layout: "canvas",
    });

    expect(meta.slug).toBe("fresh");
    const written = readProjectFile(path.join(dir, "fresh"));
    expect(written.name).toBe("Fresh");
    expect(written.kind).toBe("web");
    expect(Date.parse(written.createdAt ?? "")).not.toBeNaN();
  });

  it("refuses a colliding slug without touching the existing project", async () => {
    makeProject(dir, "taken", projectMeta("taken", { name: "Original" }));

    await expect(
      projects.createProject({
        slug: "taken",
        name: "Impostor",
        kind: "mobile",
        layout: "single",
      }),
    ).rejects.toThrow(/already exists/);

    const untouched = readProjectFile(path.join(dir, "taken"));
    expect(untouched.name).toBe("Original");
    expect(untouched.kind).toBe("web");
    expect(untouched.createdAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("refuses a slug that is not a safe folder name", async () => {
    await expect(
      projects.createProject({
        slug: "../escape",
        name: "Escape",
        kind: "web",
        layout: "canvas",
      }),
    ).rejects.toThrow(/Invalid project slug/);
  });
});

describe("deleteProject", () => {
  it("moves the project folder into the trash", async () => {
    const target = makeProject(dir, "doomed", projectMeta("doomed"));
    writeVariant(target, "a.html");

    await expect(projects.deleteProject("doomed")).resolves.toBe(true);
    expect(existsSync(target)).toBe(false);
    const trashed = trashFolders(dir, "doomed");
    expect(trashed).toHaveLength(1);
    expect(existsSync(path.join(trashed[0], "doomed", "a.html"))).toBe(true);
  });

  it("reports a miss instead of throwing", async () => {
    await expect(projects.deleteProject("never-existed")).resolves.toBe(false);
  });

  it("refuses paths that would reach outside the projects directory", async () => {
    const sibling = makeProject(dir, "bystander", projectMeta("bystander"));

    for (const slug of ["..", "../bystander", "a/b", "a\\b", ""]) {
      await expect(projects.deleteProject(slug)).resolves.toBe(false);
    }

    expect(existsSync(sibling)).toBe(true);
    expect(existsSync(dir)).toBe(true);
  });
});

describe("listVariants", () => {
  it("lists only html files, skipping metadata and folders", async () => {
    const project = makeProject(dir, "listing", projectMeta("listing"));
    await writeVariantsInTurn(project, ["beta.html", "alpha.html"]);
    writeVariant(project, "_draft.html");
    writeVariant(project, path.join("frames", "iphone.html"));

    const variants = await projects.listVariants("listing");
    expect(variants).toEqual(["beta.html", "alpha.html"]);
  });

  it("orders by creation, not by the numbers in the names", async () => {
    const project = makeProject(dir, "numbers", projectMeta("numbers"));
    await writeVariantsInTurn(project, ["v10.html", "v2.html", "v1.html"]);

    expect(await projects.listVariants("numbers")).toEqual([
      "v10.html",
      "v2.html",
      "v1.html",
    ]);
  });

  it("returns nothing for an unsafe or unknown slug", async () => {
    expect(await projects.listVariants("../..")).toEqual([]);
    expect(await projects.listVariants("ghost")).toEqual([]);
  });
});

describe("getProjectMeta", () => {
  it("reads _project.json when it is there", async () => {
    makeProject(dir, "declared", projectMeta("declared", { name: "Declared" }));
    const meta = await projects.getProjectMeta("declared");
    expect(meta?.name).toBe("Declared");
  });

  it("infers a project from a folder an agent created by hand", async () => {
    const project = makeProject(dir, "handmade");
    writeVariant(project, "only.html");

    const meta = await projects.getProjectMeta("handmade");
    expect(meta).not.toBeNull();
    expect(meta?.slug).toBe("handmade");
    expect(meta?.kind).toBe("web");
  });

  it("returns null for an empty folder with no metadata", async () => {
    makeProject(dir, "hollow");
    expect(await projects.getProjectMeta("hollow")).toBeNull();
  });
});

describe("pagePath", () => {
  it("builds a forward-slash path an agent can be pointed at", () => {
    const shown = projects.pagePath("counted", "");
    expect(shown).not.toContain("\\");
    expect(shown.endsWith("/counted") || shown === "counted").toBe(true);
  });

  it("returns nothing for an unsafe slug", () => {
    expect(projects.pagePath("../nope", "")).toBe("");
  });
});

describe("renameProject", () => {
  it("renames the folder and rewrites the metadata", async () => {
    const before = makeProject(dir, "old-name", projectMeta("old-name"));
    writeVariant(before, "hero.html");

    const meta = await projects.renameProject("old-name", "Brand New");
    expect(meta?.slug).toBe("brand-new");
    expect(meta?.name).toBe("Brand New");
    expect(existsSync(before)).toBe(false);

    const after = path.join(dir, "brand-new");
    expect(existsSync(path.join(after, "hero.html"))).toBe(true);
    const written = readProjectFile(path.join(after));
    expect(written.slug).toBeUndefined();
    expect(written.name).toBe("Brand New");
  });

  it("keeps the folder when the name slugifies to the same thing", async () => {
    makeProject(dir, "steady", projectMeta("steady", { name: "steady" }));

    const meta = await projects.renameProject("steady", "Steady");
    expect(meta?.slug).toBe("steady");
    expect(meta?.name).toBe("Steady");
    expect(existsSync(path.join(dir, "steady"))).toBe(true);
  });

  it("gives a project without metadata one on the way", async () => {
    const inferred = makeProject(dir, "bare");
    writeVariant(inferred, "a.html");

    const meta = await projects.renameProject("bare", "Now Named");
    expect(meta?.slug).toBe("now-named");
    expect(existsSync(path.join(dir, "now-named", PROJECT_FILE))).toBe(true);
  });

  it("refuses to rename onto a project that is already there", async () => {
    makeProject(dir, "mover", projectMeta("mover"));
    makeProject(dir, "blocker", projectMeta("blocker"));

    await expect(projects.renameProject("mover", "Blocker")).rejects.toThrow(
      /already exists/,
    );
    expect(existsSync(path.join(dir, "mover"))).toBe(true);
  });

  it("refuses a name that slugifies to nothing usable", async () => {
    makeProject(dir, "keeper", projectMeta("keeper"));

    await expect(projects.renameProject("keeper", "!!!")).rejects.toThrow(
      /Latin letter or digit/,
    );
  });

  it("reports a miss for a project that is not there", async () => {
    await expect(projects.renameProject("ghost", "Ghost")).resolves.toBeNull();
  });
});

describe("duplicateProject", () => {
  it("copies the folder and its variants under a free slug", async () => {
    const source = makeProject(
      dir,
      "twin",
      projectMeta("twin", { name: "Twin" }),
    );
    writeVariant(source, "one.html");
    writeVariant(source, "two.html");

    const meta = await projects.duplicateProject("twin");
    expect(meta?.slug).toBe("twin-copy");
    expect(meta?.name).toBe("Twin copy");
    expect(await projects.listVariants("twin-copy")).toEqual([
      "one.html",
      "two.html",
    ]);
    expect(await projects.listVariants("twin")).toHaveLength(2);
  });

  it("numbers the next copy rather than colliding", async () => {
    writeVariant(
      makeProject(dir, "triplet", projectMeta("triplet", { name: "Triplet" })),
      "one.html",
    );
    await projects.duplicateProject("triplet");

    const meta = await projects.duplicateProject("triplet");
    expect(meta?.slug).toBe("triplet-copy-2");
    expect(meta?.name).toBe("Triplet copy 2");
  });

  it("reports a miss for a project that is not there", async () => {
    await expect(projects.duplicateProject("ghost")).resolves.toBeNull();
  });
});

describe("variant actions", () => {
  it("renames a variant to a slugified file name", async () => {
    const project = makeProject(dir, "edits", projectMeta("edits"));
    writeVariant(project, "first-draft.html");

    const file = await projects.renameVariant(
      "edits",
      "first-draft.html",
      "Final Draft",
    );
    expect(file).toBe("final-draft.html");
    expect(existsSync(path.join(project, "final-draft.html"))).toBe(true);
    expect(existsSync(path.join(project, "first-draft.html"))).toBe(false);
  });

  it("refuses to rename onto a variant that is already there", async () => {
    const project = makeProject(dir, "clash", projectMeta("clash"));
    writeVariant(project, "a.html");
    writeVariant(project, "b.html");

    await expect(
      projects.renameVariant("clash", "a.html", "b"),
    ).rejects.toThrow(/already exists/);
    expect(existsSync(path.join(project, "a.html"))).toBe(true);
  });

  it("duplicates a variant beside itself", async () => {
    const project = makeProject(dir, "copies", projectMeta("copies"));
    writeVariant(project, "hero.html");

    expect(await projects.duplicateVariant("copies", "hero.html")).toBe(
      "hero-copy.html",
    );
    expect(await projects.duplicateVariant("copies", "hero.html")).toBe(
      "hero-copy-2.html",
    );
    expect(existsSync(path.join(project, "hero.html"))).toBe(true);
  });

  it("moves a deleted variant into the trash and reports a miss for one that is gone", async () => {
    const project = makeProject(dir, "removals", projectMeta("removals"));
    writeVariant(project, "gone.html");

    expect(await projects.deleteVariant("removals", "gone.html")).toBe(true);
    expect(existsSync(path.join(project, "gone.html"))).toBe(false);
    const trashed = trashFolders(dir, "removals-gone");
    expect(trashed).toHaveLength(1);
    expect(existsSync(path.join(trashed[0], "gone.html"))).toBe(true);
    expect(await projects.deleteVariant("removals", "gone.html")).toBe(false);
  });

  it("refuses names that are not variants of this project", async () => {
    const project = makeProject(dir, "guarded", projectMeta("guarded"));
    writeVariant(project, "safe.html");

    for (const file of [
      "_project.json",
      "../escape.html",
      "sub/deep.html",
      "safe",
      ".hidden.html",
    ]) {
      expect(projects.isValidVariantFile(file), file).toBe(false);
      expect(await projects.deleteVariant("guarded", file)).toBe(false);
    }
    expect(existsSync(path.join(project, "safe.html"))).toBe(true);
  });
});

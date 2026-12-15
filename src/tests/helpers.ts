import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type ProjectsModule = typeof import("@/utils/projects");

/** Windows can hold a just-closed handle for a moment, so removal is retried. */
export const removeTempDir = (dir: string): Promise<void> =>
  rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });

/**
 * Points the module at a throwaway directory before it is first evaluated -
 * `PROJECTS_DIR` is a module-level constant, so the import has to happen after
 * the environment is set.
 */
export const useTempProjects = async (): Promise<{
  dir: string;
  projects: ProjectsModule;
  cleanup: () => Promise<void>;
}> => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "firecanvas-test-"));
  process.env.FIRECANVAS_PROJECTS_FOLDER = dir;
  const projects = await import("@/utils/projects");
  return {
    dir,
    projects,
    cleanup: () => removeTempDir(dir),
  };
};

export const PROJECT_FILE = "_project.json";

export const TRASH_FOLDER = "_trash";

/** The folders one deletion each put in the trash, matched by what follows the date and time. */
export const trashFolders = (root: string, label: string): string[] => {
  const trash = path.join(root, TRASH_FOLDER);
  if (!existsSync(trash)) return [];
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `^\\d{4}-\\d{2}-\\d{2}-\\d{6}-${escaped}(-\\d+)?$`,
  );
  return readdirSync(trash)
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => path.join(trash, name));
};

/**
 * The project file from fields given the way the app hands a project around:
 * `pages` as `{ enabled, rootName, list }`, which the file keeps flat.
 */
export const toProjectFile = (
  meta: Record<string, unknown>,
): Record<string, unknown> => {
  const data: Record<string, unknown> = { ...meta };
  delete data.slug;
  const pages = meta.pages as Record<string, unknown> | undefined;
  if (pages && typeof pages === "object" && !Array.isArray(pages)) {
    delete data.pages;
    if (pages.enabled !== undefined) data.pagesEnabled = pages.enabled;
    if (pages.rootName !== undefined) data.rootName = pages.rootName;
    if (pages.list !== undefined) data.pages = pages.list;
  }
  return data;
};

export const writeProjectFile = (
  dir: string,
  data: Record<string, unknown>,
): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, PROJECT_FILE),
    JSON.stringify(data, null, 2),
    "utf8",
  );
};

/** The fields a test reads back; anything else is there too, unchecked. */
export interface ProjectFileData extends Record<string, unknown> {
  version?: number;
  slug?: string;
  name?: string;
  kind?: string;
  layout?: string;
  createdAt?: string;
  updatedAt?: string;
  arrangedAt?: string;
  rootName?: string;
  pagesEnabled?: boolean;
  pages?: { dir: string; name: string; variants?: Record<string, unknown> }[];
}

export const readProjectFile = (dir: string): ProjectFileData => {
  const raw = readFileSync(path.join(dir, PROJECT_FILE), "utf8");
  return JSON.parse(raw.replace(/^\uFEFF/, "")) as ProjectFileData;
};

export const makeProject = (
  root: string,
  slug: string,
  meta?: Record<string, unknown>,
): string => {
  const dir = path.join(root, slug);
  mkdirSync(dir, { recursive: true });
  if (meta) writeProjectFile(dir, toProjectFile(meta));
  return dir;
};

export interface PageData {
  order: string[];
  widths: Record<string, number>;
  heights: Record<string, { width: number; height: number }>;
  notes: unknown[];
}

const holder = (
  data: Record<string, unknown>,
  page: string,
): Record<string, unknown> | undefined =>
  page
    ? (data.pages as Record<string, unknown>[] | undefined)?.find(
        (entry) => entry.dir === page,
      )
    : data;

/** One page's data as the project file holds it, `""` for the root page. */
export const pageData = (projectDir: string, page = ""): PageData => {
  const data = existsSync(path.join(projectDir, PROJECT_FILE))
    ? readProjectFile(projectDir)
    : {};
  const variants = (holder(data, page)?.variants ?? {}) as Partial<PageData>;
  return {
    order: variants.order ?? [],
    widths: variants.widths ?? {},
    heights: variants.heights ?? {},
    notes: variants.notes ?? [],
  };
};

/** The project folder and page of a folder of variants: its own, or its parent's. */
const placeOf = (folder: string): { root: string; page: string } =>
  existsSync(path.join(folder, PROJECT_FILE))
    ? { root: folder, page: "" }
    : { root: path.dirname(folder), page: path.basename(folder) };

/** `pageData` for a folder of variants, root or page alike. */
export const folderData = (folder: string): PageData => {
  const { root, page } = placeOf(folder);
  return pageData(root, page);
};

/** `writePageData` for a folder of variants, root or page alike. */
export const writeFolderData = (
  folder: string,
  patch: Partial<PageData>,
): void => {
  const { root, page } = placeOf(folder);
  writePageData(root, page, patch);
};

/**
 * Sets parts of one page's data in the project file, the way an agent or the
 * user editing it by hand would. The page has to be listed already.
 */
export const writePageData = (
  projectDir: string,
  page: string,
  patch: Partial<PageData>,
): void => {
  const data = existsSync(path.join(projectDir, PROJECT_FILE))
    ? readProjectFile(projectDir)
    : {};
  const target = holder(data, page);
  if (!target) throw new Error(`Page "${page}" is not in the project file`);
  target.variants = {
    ...((target.variants as Record<string, unknown> | undefined) ?? {}),
    ...patch,
  };
  writeProjectFile(projectDir, data);
};

export const projectMeta = (
  slug: string,
  overrides: Record<string, unknown> = {},
) => {
  return {
    slug,
    name: slug,
    kind: "web",
    layout: "canvas",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
};

export const writeVariant = (
  dir: string,
  name: string,
  options: { viewport?: string; body?: string; padHead?: number } = {},
): string => {
  const { viewport, body = "<h1>hi</h1>", padHead = 0 } = options;
  const pad = padHead > 0 ? `<!--${"x".repeat(padHead)}-->` : "";
  const meta = viewport
    ? `<meta name="firecanvas:viewport" content="${viewport}" />`
    : "";
  const file = path.join(dir, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    file,
    `<!doctype html><html><head><title>t</title>${pad}${meta}</head><body>${body}</body></html>`,
    "utf8",
  );
  return file;
};

/**
 * Writes the variants one at a time with a pause between them, so each gets a
 * creation time of its own even where the clock ticks coarsely.
 */
export const writeVariantsInTurn = async (
  dir: string,
  names: string[],
): Promise<void> => {
  for (const [index, name] of names.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 30));
    writeVariant(dir, name);
  }
};

export const waitFor = async (
  condition: () => boolean,
  timeout = 15000,
): Promise<boolean> => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return condition();
};

let markers = 0;

/**
 * Writes to a project the watcher already follows and waits for that write to
 * be reported. One debounce reports everything seen so far together, so a test
 * of silence ends on a real event instead of hoping a delay was long enough.
 */
export const watcherCaughtUp = async (
  project: string,
  events: (string | null)[],
): Promise<void> => {
  const from = events.length;
  const slug = path.basename(project);
  writeVariant(project, `marker-${++markers}.html`);
  const seen = await waitFor(() => events.slice(from).includes(slug));
  if (!seen) throw new Error(`The watcher never reported ${slug}`);
};

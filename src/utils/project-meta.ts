import { lstatSync, realpathSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

import { config } from "@/utils/load-config";
import {
  PROJECT_FILE,
  readProjectFile,
  updateProjectFile,
  viewProjectFile,
} from "@/utils/project-file";

/** A change refused on purpose, which an endpoint answers with 409. */
export class ConflictError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ConflictError";
  }
}

/** Files already reported as unreadable, so a broken one is named once, not on every listing. */
export const reportedFiles = new Set<string>();

export const reportOnce = (
  action: "read" | "write",
  file: string,
  error: unknown,
): void => {
  const key = `${action} ${file}`;
  if (reportedFiles.has(key)) return;
  reportedFiles.add(key);
  console.error(`Could not ${action} ${file}:`, error);
};

export const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === "ENOENT";

/**
 * Variants live outside the build output, so dev and a production build read
 * and write the same files. Resolving to `public/` would make the build copy
 * them into `dist/`, leaving two directories that drift apart.
 *
 * `FIRECANVAS_ROOT` or `FIRECANVAS_PROJECTS_DIR` moves them elsewhere; the
 * default is the `projects/` folder of the app itself.
 */
const ROOT = path.resolve(process.env.FIRECANVAS_ROOT ?? process.cwd());
export const PROJECTS_DIR = path.resolve(
  process.env.FIRECANVAS_PROJECTS_DIR ?? path.join(ROOT, "projects"),
);

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export type ProjectKind = "web" | "mobile";
export type ProjectLayout = "canvas" | "single";

export interface ProjectMeta {
  slug: string;
  name: string;
  kind: ProjectKind;
  layout: ProjectLayout;
  createdAt: string;
  updatedAt: string;
  pages?: ProjectPages;
}

/** A page beside the root one: its variants live in the subfolder `dir`. */
export interface ProjectPage {
  dir: string;
  name: string;
}

export interface ProjectPages {
  /**
   * Off shows the root page alone; the other pages stay on disk and come back
   * when it is turned on. A file that does not say is on only with pages
   * listed, so pages an agent added by hand are not hidden.
   */
  enabled: boolean;
  /** The tab label of the variants kept straight in the project folder. */
  rootName: string;
  list: ProjectPage[];
}

export const isValidSlug = (slug: string): boolean => {
  return SLUG_PATTERN.test(slug);
};

/**
 * Resolves a slug to its directory, or null when it is malformed or would
 * escape the projects root. deleteProject moves the whole folder to the
 * trash, so the containment check stays even though the pattern already excludes separators.
 */
export const projectDir = (slug: string): string | null => {
  if (!isValidSlug(slug)) return null;
  const dir = path.resolve(PROJECTS_DIR, slug);
  if (!dir.startsWith(PROJECTS_DIR + path.sep)) return null;
  return dir;
};

/**
 * A link can lead anywhere on the disk, so what a path really names decides
 * whether it belongs to the project. A path that is not there yet is fine, it
 * may be about to be created; a dangling link is not, as a write through it
 * lands outside. `native` resolves the way `fs/promises` does: the plain sync
 * call leaves Windows short names as they are.
 */
const staysInProject = (root: string, target: string): boolean => {
  try {
    const real = realpathSync.native(target);
    const realRoot = realpathSync.native(root);
    return real === realRoot || real.startsWith(realRoot + path.sep);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      const found = lstatSync(target, { throwIfNoEntry: false });
      return !found?.isSymbolicLink();
    }
    console.error(`Could not resolve ${target}:`, error);
    return false;
  }
};

/** False for a page folder that is a link leading out of its project. */
export const pageStaysInProject = (slug: string, dir: string): boolean => {
  const root = projectDir(slug);
  return root !== null && staysInProject(root, dir);
};

/**
 * The folder one page keeps its variants in: the project folder for the root
 * page (`""`), a subfolder for any other. Whether the page is registered is
 * left to `resolvePage`.
 */
export const variantDir = (slug: string, page = ""): string | null => {
  const root = projectDir(slug);
  if (!root || !page) return root;
  if (!isValidSlug(page)) return null;
  const dir = path.resolve(root, page);
  if (!dir.startsWith(root + path.sep)) return null;
  return dir;
};

export const DEFAULT_ROOT_NAME = "Home";

/**
 * Agents edit the project file too, so what is read here is checked rather than
 * trusted: an entry that could not name a folder of this project is dropped.
 */
export const readPages = (meta: ProjectMeta | null): ProjectPages => {
  const raw: unknown = meta?.pages;
  const fields =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list: ProjectPage[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(fields.list) ? fields.list : []) {
    if (!entry || typeof entry !== "object") continue;
    const { dir, name } = entry as Record<string, unknown>;
    if (typeof dir !== "string" || !isValidSlug(dir) || seen.has(dir)) continue;
    seen.add(dir);
    const label = typeof name === "string" ? name.trim() : "";
    list.push({ dir, name: label || dir });
  }
  const rootName =
    typeof fields.rootName === "string" ? fields.rootName.trim() : "";
  return {
    enabled:
      typeof fields.enabled === "boolean" ? fields.enabled : list.length > 0,
    rootName: rootName || DEFAULT_ROOT_NAME,
    list,
  };
};

/** The pages the project's view shows as tabs, root first, in either layout. */
export const shownPages = (meta: ProjectMeta | null): string[] => {
  const pages = readPages(meta);
  return pages.enabled ? registeredPages(pages) : [""];
};

/** Every page in the project file, root first. */
export const registeredPages = (pages: ProjectPages): string[] => {
  return ["", ...pages.list.map((entry) => entry.dir)];
};

/** Where a variant sits inside the project folder: `file` or `dir/file`. */
export const projectRelativePath = (page: string, file: string): string => {
  return page ? `${page}/${file}` : file;
};

/**
 * The folder a request's `page` points at: `""` for none, the page itself when
 * it is registered, and null for anything else.
 */
export const resolvePage = async (
  slug: string,
  page: string | null | undefined,
): Promise<string | null> => {
  if (!page) return "";
  if (!isValidSlug(page)) return null;
  const pages = readPages(await readProjectMeta(slug));
  return pages.list.some((entry) => entry.dir === page) ? page : null;
};

/** The fields of the project file that are not the project's own. */
const NOT_META = [
  "version",
  "arrangedAt",
  "variants",
  "pages",
  "rootName",
  "pagesEnabled",
];

/**
 * The project file keeps the pages flat - `rootName`, `pagesEnabled` and a
 * list - and every reader here takes them in the shape `readPages` checks.
 */
export const metaFromFile = (data: Record<string, unknown>): ProjectMeta => {
  const meta: Record<string, unknown> = { ...data };
  for (const key of NOT_META) delete meta[key];
  if (
    data.pages !== undefined ||
    data.rootName !== undefined ||
    data.pagesEnabled !== undefined
  ) {
    /** A page's data stays in the file: the meta carries what names the page. */
    const list = Array.isArray(data.pages)
      ? data.pages.map((entry: unknown) => {
          if (!entry || typeof entry !== "object") return entry;
          const { dir, name } = entry as Record<string, unknown>;
          return { dir, name };
        })
      : data.pages;
    meta.pages = {
      enabled: data.pagesEnabled,
      rootName: data.rootName,
      list,
    };
  }
  if (meta.kind !== "web" && meta.kind !== "mobile") meta.kind = "web";
  return meta as unknown as ProjectMeta;
};

/** Writes the project's own fields and its pages, keeping every page's data by its folder. */
export const applyMeta = (
  data: Record<string, unknown>,
  meta: ProjectMeta,
): void => {
  data.name = meta.name;
  data.kind = meta.kind;
  data.layout = meta.layout;
  data.createdAt = meta.createdAt;
  data.updatedAt = meta.updatedAt;
  delete data.slug;
  if (!meta.pages) return;
  const before = Array.isArray(data.pages) ? data.pages : [];
  const byDir = new Map<string, Record<string, unknown>>();
  for (const entry of before) {
    if (entry && typeof entry === "object" && typeof entry.dir === "string") {
      byDir.set(entry.dir, entry as Record<string, unknown>);
    }
  }
  data.pagesEnabled = meta.pages.enabled;
  data.rootName = meta.pages.rootName;
  data.pages = meta.pages.list.map((page) => ({
    ...(byDir.get(page.dir) ?? {}),
    dir: page.dir,
    name: page.name,
  }));
};

export const readProjectMeta = async (
  slug: string,
): Promise<ProjectMeta | null> => {
  const dir = projectDir(slug);
  if (!dir) return null;
  const data = await viewProjectFile(dir);
  if (!data) return null;
  try {
    return await withFolderIdentity(slug, dir, metaFromFile(data));
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", dir, error);
    return null;
  }
};

/** Spelled out: the two modules import each other, so nothing of the other is read at load. */
const UNREADABLE_META_MESSAGE =
  "The project's _project.json could not be read, so it was left unchanged. Fix or remove the file and try again.";

/**
 * Every change to the project file starts from what it holds, and a file that
 * cannot be read would come back as a fresh one, without what it held. Such a
 * file is left alone until it is fixed by hand.
 */
export const checkMetaReadable = async (slug: string): Promise<void> => {
  const dir = projectDir(slug);
  if (!dir) return;
  const read = await readProjectFile(dir);
  if (read.state !== "broken") return;
  console.error(`Could not read the ${PROJECT_FILE} of "${slug}":`, read.error);
  throw new ConflictError(UNREADABLE_META_MESSAGE, { cause: read.error });
};

const isDate = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

const isLayout = (value: unknown): value is ProjectLayout =>
  value === "canvas" || value === "single";

/**
 * A project file written by hand may carry no layout, or one this app does not
 * know. Every reader then takes the one a new project gets, so the project
 * list and the project's own view cannot disagree about it.
 */
export const withDefaultLayout = (meta: ProjectMeta): ProjectMeta =>
  isLayout(meta.layout) ? meta : { ...meta, layout: defaultLayout() };

const defaultLayout = (): ProjectLayout => {
  const fallback = config.newProject.layout;
  return isLayout(fallback) ? fallback : "canvas";
};

/**
 * The folder name is the project's identity: a folder copied by hand keeps the
 * project file of its original, and an agent may write one with no name or
 * dates. Missing dates fall back to the folder's, as for a folder with no
 * project file at all.
 */
const withFolderIdentity = async (
  slug: string,
  dir: string,
  meta: ProjectMeta,
): Promise<ProjectMeta> => {
  const name =
    typeof meta.name === "string" && meta.name.trim() ? meta.name : slug;
  const base = withDefaultLayout(meta);
  if (isDate(meta.createdAt) && isDate(meta.updatedAt)) {
    return { ...base, slug, name };
  }
  const at = (await stat(dir)).mtime.toISOString();
  return {
    ...base,
    slug,
    name,
    createdAt: isDate(meta.createdAt) ? meta.createdAt : at,
    updatedAt: isDate(meta.updatedAt) ? meta.updatedAt : at,
  };
};

export const writeProjectMeta = async (meta: ProjectMeta): Promise<void> => {
  const dir = projectDir(meta.slug);
  if (!dir) throw new Error(`Invalid project slug "${meta.slug}"`);
  await updateProjectFile(dir, (data) => {
    applyMeta(data, meta);
  });
};

/**
 * A folder an agent created by hand has no project file. Treating it as a
 * project keeps variants that exist on disk from being invisible in the UI.
 */
export const inferProjectMeta = async (
  slug: string,
): Promise<ProjectMeta | null> => {
  const dir = projectDir(slug);
  if (!dir) return null;
  try {
    const at = (await stat(dir)).mtime.toISOString();
    return {
      slug,
      name: slug,
      kind: "web",
      layout: defaultLayout(),
      createdAt: at,
      updatedAt: at,
    };
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", dir, error);
    return null;
  }
};

/** The absolute path, for pasting into a file manager. */
export const projectFullPath = (slug: string): string => {
  return projectDir(slug) ?? "";
};

/** The path an agent should be pointed at for one page's folder, relative to where it runs. */
export const pagePath = (slug: string, page: string): string => {
  const dir = variantDir(slug, page);
  if (!dir) return "";
  const relative = path.relative(process.cwd(), dir);
  return (relative.startsWith("..") ? dir : relative).split(path.sep).join("/");
};

/** `projectFullPath` for one page's folder. */
export const pageFullPath = (slug: string, page: string): string => {
  return variantDir(slug, page) ?? "";
};

/** `_` marks metadata, a dot a hidden file, and a separator would point outside the project. */
const VARIANT_FILE = /^[^\0/\\]+\.html$/i;

/**
 * On Windows `C:a.html` is another way to name `a.html` and `a.html:b` a stream
 * of that file, so both get past every check on the name. Anywhere else a colon
 * is an ordinary character.
 */
export const hasWindowsColon = (name: string): boolean =>
  process.platform === "win32" && name.includes(":");

export const isValidVariantFile = (file: string): boolean => {
  return (
    VARIANT_FILE.test(file) &&
    !file.startsWith("_") &&
    !file.startsWith(".") &&
    !hasWindowsColon(file)
  );
};

/**
 * Resolves a variant to its file, or null when the name is not one this app
 * would ever list. The containment check stays on top of the pattern: a rename
 * or a delete must never reach outside the project's own folder.
 */
export const variantPath = (
  slug: string,
  file: string,
  page = "",
): string | null => {
  const root = projectDir(slug);
  const dir = variantDir(slug, page);
  if (!root || !dir || !isValidVariantFile(file)) return null;
  const full = path.resolve(dir, file);
  if (!full.startsWith(dir + path.sep)) return null;
  return staysInProject(root, full) ? full : null;
};

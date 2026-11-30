import { existsSync } from "node:fs";
import { lstat, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";

import {
  isReservedName,
  PAGE_NAME_MAX,
  PAGE_NAME_MIN,
  RESERVED_NAME_MESSAGE,
} from "@/utils/names";
import { FOLDER_IN_USE } from "@/utils/project-actions";
import { isMissing, writeProjectMeta } from "@/utils/project-meta";
import {
  changeMeta,
  checkMetaReadable,
  getProjectMeta,
  isValidSlug,
  projectFullPath,
  type ProjectPages,
  readPages,
  variantDir,
} from "@/utils/projects";
import { slugify } from "@/utils/slugify";
import { moveToTrash } from "@/utils/trash";

/** A refused page change, with the status an endpoint should answer with. */
export class PageError extends Error {
  readonly status: 400 | 404 | 409;

  constructor(message: string, status: 400 | 404 | 409) {
    super(message);
    this.name = "PageError";
    this.status = status;
  }
}

const checkPageName = (name: string): string => {
  const label = name.trim();
  if (label.length < PAGE_NAME_MIN) {
    throw new PageError("Page name must not be empty", 400);
  }
  if (label.length > PAGE_NAME_MAX) {
    throw new PageError(
      `Page name must be at most ${PAGE_NAME_MAX} characters`,
      400,
    );
  }
  return label;
};

/**
 * Applies one change to the project's pages and saves it. `updatedAt` is left
 * alone, as with the design system: no variant has been touched. Null when
 * the project does not exist.
 */
const updatePages = async (
  slug: string,
  edit: (pages: ProjectPages) => ProjectPages | Promise<ProjectPages>,
): Promise<ProjectPages | null> => {
  const dir = projectFullPath(slug);
  if (!dir || !existsSync(dir)) return null;
  return changeMeta(slug, async () => {
    await checkMetaReadable(slug);
    const meta = await getProjectMeta(slug);
    if (!meta) return null;
    const pages = await edit(readPages(meta));
    await writeProjectMeta({ ...meta, pages });
    return pages;
  });
};

const hasPage = (pages: ProjectPages, dir: string): boolean =>
  pages.list.some((entry) => entry.dir === dir);

/** Variants link to shared files in this folder, so it can never be a page. */
const ASSETS_DIR = "assets";

/**
 * Adds a page at the end of the tabs. An empty folder under that name is taken
 * over. One that holds anything is refused: what is left in it would show up
 * on the page, and deleting the page would delete it.
 */
export const createPage = async (
  slug: string,
  name: string,
): Promise<{ dir: string; pages: ProjectPages } | null> => {
  const label = checkPageName(name);
  const dir = slugify(label);
  if (!isValidSlug(dir)) {
    throw new PageError("Name contains only invalid characters", 400);
  }
  if (isReservedName(dir)) {
    throw new PageError(RESERVED_NAME_MESSAGE, 400);
  }
  if (dir === ASSETS_DIR) {
    throw new PageError(
      `"${dir}" is kept for the files of the project, so a page cannot use it`,
      400,
    );
  }

  const pages = await updatePages(slug, async (pages) => {
    if (hasPage(pages, dir)) {
      throw new PageError(`Page "${dir}" already exists`, 409);
    }
    const folder = variantDir(slug, dir);
    if (!folder) throw new PageError("Invalid page folder", 400);
    const found = await stat(folder).catch((error: unknown) => {
      if (!isMissing(error)) console.error(error);
      return null;
    });
    if (found && !found.isDirectory()) {
      throw new PageError(
        `A file named "${dir}" is in the project folder`,
        409,
      );
    }
    if (found && (await readdir(folder)).length > 0) {
      throw new PageError(
        `A folder named "${dir}" with files in it is in the project folder`,
        409,
      );
    }
    if (!found) await mkdir(folder);
    return {
      ...pages,
      enabled: true,
      list: [...pages.list, { dir, name: label }],
    };
  });
  return pages ? { dir, pages } : null;
};

/** Shows or hides the tabs; no folder is touched either way. */
export const setPagesEnabled = (
  slug: string,
  enabled: boolean,
): Promise<ProjectPages | null> =>
  updatePages(slug, (pages) => ({ ...pages, enabled }));

/** Changes a tab's label only; the folder keeps its name. No `dir` is the root page. */
export const renamePage = async (
  slug: string,
  dir: string | null,
  name: string,
): Promise<ProjectPages | null> => {
  const label = checkPageName(name);
  return updatePages(slug, (pages) => {
    if (!dir) return { ...pages, rootName: label };
    if (!hasPage(pages, dir)) throw new PageError("Page not found", 404);
    return {
      ...pages,
      list: pages.list.map((entry) =>
        entry.dir === dir ? { ...entry, name: label } : entry,
      ),
    };
  });
};

/**
 * The folder a page delete may move to the trash, or null when it is gone
 * already. The whole folder goes and `variantDir` answers the project folder
 * for an empty page, so this checks the path on top of `_project.json`: a real folder
 * directly inside the project, never a link leading somewhere else.
 */
const deletableFolder = async (
  slug: string,
  dir: string,
): Promise<string | null> => {
  const root = projectFullPath(slug);
  const folder = dir ? variantDir(slug, dir) : null;
  if (!root || !folder || path.dirname(folder) !== root) {
    throw new PageError("Invalid page folder", 400);
  }
  try {
    const found = await lstat(folder);
    if (found.isDirectory()) return folder;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  throw new PageError(
    `"${dir}" is not a real folder of this project, so it was left alone`,
    409,
  );
};

const trashFolder = async (
  slug: string,
  dir: string,
  folder: string,
): Promise<void> => {
  try {
    await moveToTrash(folder, `${slug}-${dir}`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (!code || !FOLDER_IN_USE.has(code)) throw error;
    console.error(`Could not move the folder ${folder} to the trash:`, error);
    throw new PageError(
      "The page folder is in use by another program (an editor, a file watcher or an antivirus), so it was not deleted. Close it and try again.",
      409,
    );
  }
};

/**
 * Moves the page's folder into the trash, then takes it off the tabs. In that
 * order: a move that fails keeps the tab to try again from, and a folder that
 * is gone already only loses its tab.
 */
export const removePage = (
  slug: string,
  dir: string,
): Promise<ProjectPages | null> =>
  updatePages(slug, async (pages) => {
    if (!hasPage(pages, dir)) throw new PageError("Page not found", 404);
    const folder = await deletableFolder(slug, dir);
    if (folder) await trashFolder(slug, dir, folder);
    return { ...pages, list: pages.list.filter((entry) => entry.dir !== dir) };
  });

/**
 * Puts the tabs in the order of `order`, which names every page but the root
 * one exactly once; the root page always stays first.
 */
export const reorderPages = (
  slug: string,
  order: string[],
): Promise<ProjectPages | null> =>
  updatePages(slug, (pages) => {
    const complete =
      order.length === pages.list.length &&
      new Set(order).size === order.length &&
      order.every((dir) => hasPage(pages, dir));
    if (!complete) {
      throw new PageError("The order must name every page exactly once", 409);
    }
    return {
      ...pages,
      list: [...pages.list].sort(
        (a, b) => order.indexOf(a.dir) - order.indexOf(b.dir),
      ),
    };
  });

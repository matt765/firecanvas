import { existsSync } from "node:fs";
import {
  copyFile,
  lstat,
  readFile,
  rename,
  rm,
  unlink,
} from "node:fs/promises";
import path from "node:path";

import type { DesignLook } from "@/utils/design-look";
import {
  catalogDesignFile,
  describeDesign,
  matchCatalogCopy,
  readDesignFile,
} from "@/utils/design-systems";
import { MAX_DESIGN_BYTES } from "@/utils/design-tokens";
import {
  ConflictError,
  isMissing,
  pageStaysInProject,
  projectDir,
} from "@/utils/project-meta";
import { retryInUse } from "@/utils/project-writes";
import { moveToTrash } from "@/utils/trash";

export const PROJECT_DESIGN_FILE = "DESIGN.md";

export const OWN_DESIGN_MESSAGE =
  "This project has its own DESIGN.md, so the app leaves it alone. To pick a style from the catalog, remove or move that file yourself.";

export type ProjectDesign =
  | { kind: "none" }
  | { kind: "catalog"; id: string }
  | {
      kind: "own";
      /** False for a file that is too large, a link out of the project, or not a file. */
      readable: boolean;
      name: string;
      palette: string[];
      blurb: string;
      look: DesignLook | null;
    };

const UNREADABLE: ProjectDesign = {
  kind: "own",
  readable: false,
  name: PROJECT_DESIGN_FILE,
  palette: [],
  blurb: "",
  look: null,
};

/** One DESIGN.md per project, in its folder: it holds for every page. */
export const projectDesignFile = (slug: string): string | null => {
  const dir = projectDir(slug);
  if (!dir) return null;
  const file = path.join(dir, PROJECT_DESIGN_FILE);
  return pageStaysInProject(slug, file) ? file : null;
};

/** The project's DESIGN.md as text, for its preview; null when there is none to read. */
export const readProjectDesignText = async (
  slug: string,
): Promise<string | null> => {
  const file = projectDesignFile(slug);
  return file ? readDesignFile(file) : null;
};

export const readProjectDesign = async (
  slug: string,
): Promise<ProjectDesign> => {
  const dir = projectDir(slug);
  if (!dir) return { kind: "none" };
  const file = projectDesignFile(slug);
  if (!file) return UNREADABLE;

  try {
    const info = await lstat(file);
    if (!info.isFile() || info.size > MAX_DESIGN_BYTES) return UNREADABLE;
    const bytes = await readFile(file);
    const id = await matchCatalogCopy(bytes);
    if (id) return { kind: "catalog", id };
    return {
      kind: "own",
      readable: true,
      ...describeDesign(bytes.toString("utf8"), PROJECT_DESIGN_FILE),
    };
  } catch (error) {
    if (isMissing(error)) return { kind: "none" };
    console.error(`Could not read ${file}:`, error);
    return UNREADABLE;
  }
};

let tempCounter = 0;

export const NOT_A_FILE_MESSAGE =
  "The project's DESIGN.md is not a file, so the app cannot replace it.";

/**
 * Copies the chosen catalog file into the project, or removes the copy for
 * null. A byte-for-byte copy of a catalog file is replaced or removed freely;
 * a file the user or an agent wrote goes to the trash, and only when
 * `replaceOwn` says the user agreed, or the call is refused with a conflict. Returns null
 * for a project that does not exist.
 */
export const setProjectDesign = async (
  slug: string,
  id: string | null,
  replaceOwn = false,
): Promise<ProjectDesign | null> => {
  const dir = projectDir(slug);
  if (!dir || !existsSync(dir)) return null;
  const file = projectDesignFile(slug);
  if (!file) throw new ConflictError(OWN_DESIGN_MESSAGE);

  const guard = async () => {
    const current = await readProjectDesign(slug);
    if (current.kind !== "own") return current;
    if (!replaceOwn) throw new ConflictError(OWN_DESIGN_MESSAGE);
    /** A folder under that name is never removed: only a file or a link to one. */
    if ((await lstat(file)).isDirectory()) {
      throw new ConflictError(NOT_A_FILE_MESSAGE);
    }
    return current;
  };

  const trashOwn = () => moveToTrash(file, `${slug}-design-md`);

  const current = await guard();
  if (id === null) {
    if (current.kind === "own") await trashOwn();
    else if (current.kind !== "none") await retryInUse(() => unlink(file));
    return { kind: "none" };
  }

  const source = catalogDesignFile(id);
  if (!source) throw new ConflictError("Unknown design system");
  const temp = `${file}.${process.pid}.${tempCounter++}.tmp`;
  try {
    await copyFile(source, temp);
    /** Checked again right before the swap, so a file written meanwhile is not lost. */
    if ((await guard()).kind === "own") await trashOwn();
    await retryInUse(() => rename(temp, file));
  } catch (error) {
    await rm(temp, { force: true }).catch((cleanupError: unknown) => {
      console.error(`Could not remove ${temp}:`, cleanupError);
    });
    throw error;
  }
  return { kind: "catalog", id };
};

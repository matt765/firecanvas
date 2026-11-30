import { mkdir, rename, rmdir } from "node:fs/promises";
import path from "node:path";

import { isMissing, PROJECTS_DIR } from "@/utils/project-meta";
import { retryInUse } from "@/utils/project-writes";

/** `_` cannot start a slug, so the list skips this folder and no project takes its name. */
export const TRASH_FOLDER = "_trash";

export const TRASH_DIR = path.join(PROJECTS_DIR, TRASH_FOLDER);

/** Far more deletions than one second sees, so the search always ends. */
const NUMBER_LIMIT = 999;

const pad = (value: number): string => String(value).padStart(2, "0");

/** The server's local time as `YYYY-MM-DD-HHmmss`, so the folders sort by when they were deleted. */
export const trashStamp = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-` +
  `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;

/**
 * A new folder for one deletion. Making it is what claims the name, so two
 * deletions at the same moment never end up in one folder.
 */
const claimFolder = async (label: string): Promise<string> => {
  await mkdir(TRASH_DIR, { recursive: true });
  const base = `${trashStamp(new Date())}-${label}`;
  for (let n = 1; n <= NUMBER_LIMIT; n++) {
    const folder = path.join(TRASH_DIR, n === 1 ? base : `${base}-${n}`);
    try {
      await mkdir(folder);
      return folder;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  throw new Error(`Too many deletions named "${base}" in ${TRASH_DIR}`);
};

/**
 * Moves a file or folder of the projects folder into a folder of its own in
 * the trash, under its own name. A move that fails leaves it where it was and
 * is thrown; nothing is ever removed in its place. Null when it was gone.
 */
export const moveToTrash = async (
  target: string,
  label: string,
): Promise<string | null> => {
  const folder = await claimFolder(label);
  const destination = path.join(folder, path.basename(target));
  try {
    await retryInUse(() => rename(target, destination));
    return destination;
  } catch (error) {
    /** Only the empty folder claimed above; `rmdir` refuses one with anything in it. */
    await rmdir(folder).catch((cleanupError: unknown) => {
      console.error(
        `Could not remove the empty folder ${folder}:`,
        cleanupError,
      );
    });
    if (isMissing(error)) return null;
    throw error;
  }
};

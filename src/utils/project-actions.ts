import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, cp, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";

import { serverError } from "@/utils/http";
import { isReservedName, RESERVED_NAME_MESSAGE } from "@/utils/names";
import { PROJECT_FILE, updateProjectFile } from "@/utils/project-file";
import {
  applyMeta,
  checkMetaReadable,
  ConflictError,
  isMissing,
  isValidVariantFile,
  pageStaysInProject,
  projectDir,
  type ProjectKind,
  type ProjectLayout,
  type ProjectMeta,
  PROJECTS_DIR,
  variantDir,
  variantPath,
  writeProjectMeta,
} from "@/utils/project-meta";
import {
  appendToOrder,
  insertAfterInOrder,
  removeFromOrder,
  replaceInOrder,
} from "@/utils/project-order";
import { getProjectMeta } from "@/utils/project-variants";
import { carryWidth, dropWidth, shareWidth } from "@/utils/project-widths";
import {
  FOLDER_IN_USE,
  isInUse,
  renameCase,
  retryInUse,
} from "@/utils/project-writes";
import { NO_SLUG_MESSAGE, slugify } from "@/utils/slugify";

export interface CreateProjectInput {
  slug: string;
  name: string;
  kind: ProjectKind;
  layout: ProjectLayout;
}

const takenProjectMessage = (slug: string): string =>
  `A project with the folder name "${slug}" already exists. Pick another name.`;

export { FOLDER_IN_USE, isInUse };

export const inUseMessage = (subject: string, outcome: string): string =>
  `${subject} is in use by another program (an editor, a file watcher or an antivirus), so it could not be ${outcome}. Close it and try again.`;

/** What a route answers when a save fails: a refusal the user can act on, or a server error. */
export const saveFailed = (
  label: string,
  subject: string,
  error: unknown,
): Response => {
  if (error instanceof ConflictError) {
    return new Response(error.message, { status: 409 });
  }
  if (isInUse(error)) {
    const message = inUseMessage(subject, "saved");
    console.error(message, error);
    return new Response(message, { status: 409 });
  }
  return serverError(label, error);
};

const refuseInUse = async (
  action: () => Promise<void>,
  message: string,
): Promise<void> => {
  try {
    await action();
  } catch (error) {
    if (!isInUse(error)) throw error;
    console.error(message, error);
    throw new ConflictError(message, { cause: error });
  }
};

/** `_` cannot start a slug, so the list skips this folder and no name collides with it. */
const workFolder = (purpose: string, slug: string): string =>
  path.join(PROJECTS_DIR, `_${purpose}-${slug}-${randomUUID()}`);

const removeFolder = (dir: string): Promise<void> =>
  rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });

/**
 * A real folder with no project file and no variant is not on the project list,
 * so its name is free. The exact name is compared because a folder differing
 * only by case opens under this path, yet the list would still skip it.
 */
const isUnclaimedFolder = async (
  slug: string,
  dir: string,
): Promise<boolean> => {
  const siblings = await readdir(PROJECTS_DIR, { withFileTypes: true });
  const found = siblings.find((entry) => entry.name === slug);
  if (!found?.isDirectory() || existsSync(path.join(dir, PROJECT_FILE))) {
    return false;
  }
  const entries = await readdir(dir, { withFileTypes: true });
  return !entries.some(
    (entry) => !entry.isDirectory() && isValidVariantFile(entry.name),
  );
};

export const createProject = async (
  input: CreateProjectInput,
): Promise<ProjectMeta> => {
  const dir = projectDir(input.slug);
  if (!dir) {
    throw new Error(`Invalid project slug "${input.slug}"`);
  }
  if (isReservedName(input.slug)) {
    throw new ConflictError(RESERVED_NAME_MESSAGE);
  }
  if (existsSync(dir) && !(await isUnclaimedFolder(input.slug, dir))) {
    throw new ConflictError(takenProjectMessage(input.slug));
  }

  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    slug: input.slug,
    name: input.name,
    kind: input.kind,
    layout: input.layout,
    createdAt: now,
    updatedAt: now,
  };
  await writeProjectMeta(meta);

  return meta;
};

/**
 * The move comes first because Windows refuses it while anything in the folder
 * is held, so a held project is refused whole instead of losing part of itself.
 */
export const deleteProject = async (slug: string): Promise<boolean> => {
  const dir = projectDir(slug);
  if (!dir || !existsSync(dir)) return false;
  const doomed = workFolder("deleted", slug);
  try {
    await refuseInUse(
      () => retryInUse(() => rename(dir, doomed)),
      inUseMessage("The project folder", "deleted"),
    );
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
  try {
    await refuseInUse(
      () => removeFolder(doomed),
      inUseMessage("The project folder", "fully deleted"),
    );
  } catch (error) {
    await rename(doomed, dir).catch((restoreError: unknown) => {
      console.error(`Could not move ${doomed} back to ${dir}:`, restoreError);
    });
    throw error;
  }
  return true;
};

/**
 * The folder name is the slug, so a rename moves the project's directory and
 * every URL that points at it. A name that slugifies to what it already is
 * only rewrites the label.
 */
export const renameProject = async (
  slug: string,
  name: string,
): Promise<ProjectMeta | null> => {
  const dir = projectDir(slug);
  if (!dir || !existsSync(dir)) return null;
  const meta = await getProjectMeta(slug);
  if (!meta) return null;

  const nextSlug = slugify(name);
  const nextDir = projectDir(nextSlug);
  if (!nextDir) {
    throw new ConflictError(NO_SLUG_MESSAGE);
  }
  if (nextSlug !== slug && isReservedName(nextSlug)) {
    throw new ConflictError(RESERVED_NAME_MESSAGE);
  }
  await checkMetaReadable(slug);
  if (nextSlug !== slug) {
    if (existsSync(nextDir)) {
      throw new ConflictError(takenProjectMessage(nextSlug));
    }
    await refuseInUse(
      () => retryInUse(() => rename(dir, nextDir)),
      inUseMessage("The project folder", "renamed"),
    );
  }

  /** A rename counts as work on the project, so it moves to the front of the list. */
  const next: ProjectMeta = {
    ...meta,
    slug: nextSlug,
    name,
    updatedAt: new Date().toISOString(),
  };
  await writeProjectMeta(next);
  return next;
};

const saveMeta = (meta: ProjectMeta): Promise<void> =>
  refuseInUse(
    () => writeProjectMeta(meta),
    inUseMessage(`The project's ${PROJECT_FILE}`, "saved"),
  );

export const setProjectLayout = async (
  slug: string,
  layout: ProjectLayout,
): Promise<ProjectMeta | null> => {
  const dir = projectDir(slug);
  if (!dir || !existsSync(dir)) return null;
  return changeMeta(slug, async () => {
    await checkMetaReadable(slug);
    const meta = await getProjectMeta(slug);
    if (!meta) return null;

    const next: ProjectMeta = { ...meta, layout };
    await saveMeta(next);
    return next;
  });
};

const metaChanges = new Map<string, Promise<unknown>>();

/**
 * Every change to the project file reads it, edits it and writes it back. Two at
 * once would both start from the same state and the later write would drop
 * the earlier change, so changes to one project run one after another.
 */
export const changeMeta = <T>(
  slug: string,
  change: () => Promise<T>,
): Promise<T> => {
  const run = (metaChanges.get(slug) ?? Promise.resolve()).then(change);
  /** The caller gets the failure from `run`; the queue only keeps the order. */
  const guarded = run.catch(() => {});
  metaChanges.set(slug, guarded);
  void guarded.then(() => {
    if (metaChanges.get(slug) === guarded) metaChanges.delete(slug);
  });
  return run;
};

const COPY_LIMIT = 99;
/** Leaves room for the longest "-copy-99" the search below can append. */
const COPY_STEM = 55;

const copyLabel = (n: number) => (n === 1 ? "copy" : `copy ${n}`);
const copySuffix = (n: number) => copyLabel(n).replace(" ", "-");

/** The first copy number whose name nothing has taken yet. */
const freeCopy = (taken: (n: number) => boolean): number => {
  for (let n = 1; n <= COPY_LIMIT; n++) {
    if (!taken(n)) return n;
  }
  return 0;
};

/** Not a slug, so this queue is shared by every copy and by no project. */
const COPY_QUEUE = "_copies";

/**
 * A copy is built under a working name and takes its real one only when it is
 * whole, so a copy that fails leaves no folder holding the name. Copies run one
 * at a time: two picking one free name would both finish, and one lose it.
 */
export const duplicateProject = (slug: string): Promise<ProjectMeta | null> =>
  changeMeta(COPY_QUEUE, async () => {
    const dir = projectDir(slug);
    if (!dir || !existsSync(dir)) return null;
    const meta = await getProjectMeta(slug);
    if (!meta) return null;

    const stem = slug.slice(0, COPY_STEM);
    const copy = freeCopy((n) => {
      const target = projectDir(`${stem}-${copySuffix(n)}`);
      return target === null || existsSync(target);
    });
    const nextSlug = `${stem}-${copySuffix(copy)}`;
    const nextDir = copy === 0 ? null : projectDir(nextSlug);
    if (!nextDir) {
      throw new ConflictError(`Too many copies of "${slug}"`);
    }

    const now = new Date().toISOString();
    const next: ProjectMeta = {
      ...meta,
      slug: nextSlug,
      name: `${meta.name} ${copyLabel(copy)}`,
      createdAt: now,
      updatedAt: now,
    };

    const temp = workFolder("copy", slug);
    try {
      await cp(dir, temp, { recursive: true });
      await updateProjectFile(temp, (data) => {
        applyMeta(data, next);
      });
      await refuseInUse(
        () => retryInUse(() => rename(temp, nextDir)),
        inUseMessage("The new copy", "finished"),
      );
    } catch (error) {
      await removeFolder(temp).catch((cleanupError: unknown) => {
        console.error(`Could not remove ${temp}:`, cleanupError);
      });
      throw error;
    }
    return next;
  });

/** Two spellings of one name are the same file on a file system that ignores case. */
const isSameFile = async (a: string, b: string): Promise<boolean> => {
  try {
    const [first, second] = await Promise.all([stat(a), stat(b)]);
    return first.dev === second.dev && first.ino === second.ino;
  } catch (error) {
    console.error(`Could not compare ${a} with ${b}:`, error);
    return false;
  }
};

const ORDER_IN_USE =
  "The variant was changed, but _project.json is in use by another program (an editor, a file watcher or an antivirus), so its place in the order was not saved.";

/**
 * The file has already changed by now, so the callers run this last: whatever
 * else belongs to the file has followed it before the failure is reported.
 */
const saveOrder = (action: () => Promise<void>): Promise<void> =>
  refuseInUse(action, ORDER_IN_USE);

/** A rename overwrites what it lands on, so the check and the move run in turn. */
const variantQueue = (slug: string, page: string): string => `${slug}/${page}`;

/** `follow` moves what lives outside the file, such as its notes. */
export const renameVariant = (
  slug: string,
  file: string,
  name: string,
  page = "",
  follow?: (next: string) => Promise<void>,
): Promise<string | null> =>
  changeMeta(variantQueue(slug, page), async () => {
    const full = variantPath(slug, file, page);
    if (!full || !existsSync(full)) return null;

    const next = `${slugify(name.replace(/\.html$/i, ""))}.html`;
    const nextFull = variantPath(slug, next, page);
    if (!nextFull) {
      throw new ConflictError("Name contains only invalid characters");
    }
    if (isReservedName(next)) {
      throw new ConflictError(RESERVED_NAME_MESSAGE);
    }
    if (nextFull !== full) {
      const caseOnly = nextFull.toLowerCase() === full.toLowerCase();
      if (
        existsSync(nextFull) &&
        !(caseOnly && (await isSameFile(full, nextFull)))
      ) {
        throw new ConflictError(`Variant "${next}" already exists`);
      }
      await shareWidth(slug, page, file, next);
      try {
        await refuseInUse(
          () =>
            retryInUse(() =>
              caseOnly ? renameCase(full, nextFull) : rename(full, nextFull),
            ),
          inUseMessage(`The variant "${file}"`, "renamed"),
        );
      } catch (error) {
        await dropWidth(slug, page, next);
        throw error;
      }
      await follow?.(next);
      await dropWidth(slug, page, file);
      await saveOrder(() => replaceInOrder(path.dirname(full), file, next));
    }
    return next;
  });

/**
 * Both pages' queues are held, as the name is checked on one and the file
 * leaves the other. They are always taken in the same order, or two moves in
 * opposite directions would wait for each other for good.
 */
export const moveVariant = async (
  slug: string,
  file: string,
  from: string,
  to: string,
  follow?: () => Promise<void>,
): Promise<string | null> => {
  if (from === to) {
    throw new ConflictError(`The variant "${file}" is already on that page`);
  }
  const [first, second] = [
    variantQueue(slug, from),
    variantQueue(slug, to),
  ].sort();
  return changeMeta(first, () =>
    changeMeta(second, async () => {
      const full = variantPath(slug, file, from);
      if (!full || !existsSync(full)) return null;

      const dir = variantDir(slug, to);
      const nextFull = variantPath(slug, file, to);
      if (
        !dir ||
        !nextFull ||
        !existsSync(dir) ||
        !pageStaysInProject(slug, dir)
      ) {
        throw new ConflictError(
          "The folder of that page is missing or cannot be used, so the variant stayed where it is.",
        );
      }
      if (existsSync(nextFull)) {
        throw new ConflictError(
          `That page already has a variant named "${file}". Rename one of them and try again.`,
        );
      }

      await carryWidth(slug, from, to, file);
      try {
        await refuseInUse(
          () => retryInUse(() => rename(full, nextFull)),
          inUseMessage(`The variant "${file}"`, "moved"),
        );
      } catch (error) {
        await dropWidth(slug, to, file);
        throw error;
      }
      await follow?.();
      await dropWidth(slug, from, file);
      await saveOrder(() => removeFromOrder(path.dirname(full), file));
      await saveOrder(() => appendToOrder(slug, to, file));
      return file;
    }),
  );
};

export const deleteVariant = async (
  slug: string,
  file: string,
  page = "",
  follow?: () => Promise<void>,
): Promise<boolean> => {
  const full = variantPath(slug, file, page);
  if (!full || !existsSync(full)) return false;
  await refuseInUse(
    () => retryInUse(() => rm(full, { force: true })),
    inUseMessage(`The variant "${file}"`, "deleted"),
  );
  await follow?.();
  await dropWidth(slug, page, file);
  await saveOrder(() => removeFromOrder(path.dirname(full), file));
  return true;
};

export const duplicateVariant = async (
  slug: string,
  file: string,
  page = "",
  follow?: (next: string) => Promise<void>,
): Promise<string | null> => {
  const full = variantPath(slug, file, page);
  if (!full || !existsSync(full)) return null;

  const stem = file.replace(/\.html$/i, "").slice(0, COPY_STEM);
  const copy = freeCopy((n) => {
    const target = variantPath(slug, `${stem}-${copySuffix(n)}.html`, page);
    return target === null || existsSync(target);
  });
  const next = `${stem}-${copySuffix(copy)}.html`;
  const nextFull = copy === 0 ? null : variantPath(slug, next, page);
  if (!nextFull) {
    throw new ConflictError(`Too many copies of "${file}"`);
  }

  await shareWidth(slug, page, file, next);
  try {
    await refuseInUse(
      () => retryInUse(() => copyFile(full, nextFull)),
      inUseMessage(`The variant "${file}"`, "copied"),
    );
  } catch (error) {
    await dropWidth(slug, page, next);
    throw error;
  }
  await follow?.(next);
  await saveOrder(() => insertAfterInOrder(path.dirname(full), file, next));
  return next;
};

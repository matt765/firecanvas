import { readFileSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import {
  ConflictError,
  isMissing,
  PROJECTS_DIR,
  reportedFiles,
  reportOnce,
} from "@/utils/project-meta";
import { retryInUse, writeJson } from "@/utils/project-writes";

/**
 * Everything the app keeps about one project, in one file in its folder: the
 * project's own fields, its pages, and for every page the order, the widths,
 * the measured heights and the notes of its variants. Page folders hold
 * variants only.
 */
export const PROJECT_FILE = "_project.json";
const VERSION = 1;

export type ProjectFile = Record<string, unknown>;

export interface VariantSize {
  width: number;
  height: number;
  /** The file's modification time when it was measured; absent in older files. */
  mtime?: number;
}

/** One page's data: the root page's sits at the top, every other page's in its entry. */
export interface VariantData {
  order: string[];
  widths: Record<string, number>;
  heights: Record<string, VariantSize>;
  notes: unknown[];
}

export type ProjectFileState =
  | { state: "missing" }
  | { state: "ok"; data: ProjectFile }
  /** `data` is the last version read whole, so the project shows as it was. */
  | { state: "broken"; data: ProjectFile | null; error: unknown };

const DAMAGED_MESSAGE = `The project's ${PROJECT_FILE} cannot be read, so nothing was changed. Fix the file and try again.`;

const lastGood = new Map<string, ProjectFile>();
/** What the app last wrote to each file, so the watcher can tell its own writes. */
const ownWrites = new Map<string, string>();
const queues = new Map<string, Promise<unknown>>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const serialize = (data: ProjectFile): string =>
  JSON.stringify(data, null, 2) + "\n";

/** Agents edit the file too, so what comes back is checked, never trusted. */
const parse = (raw: string): ProjectFile => {
  const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/u, ""));
  if (!isRecord(parsed)) {
    throw new SyntaxError(`${PROJECT_FILE} does not hold an object`);
  }
  return parsed;
};

/** The project folder and the page a folder of variants belongs to. */
export const locateFolder = (
  dir: string,
): { root: string; page: string } | null => {
  const relative = path.relative(PROJECTS_DIR, path.resolve(dir));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  const parts = relative.split(path.sep);
  if (parts.length > 2) return null;
  return { root: path.join(PROJECTS_DIR, parts[0]), page: parts[1] ?? "" };
};

const settle = (root: string, file: string, raw: string): ProjectFileState => {
  try {
    const data = parse(raw);
    lastGood.set(root, data);
    reportedFiles.delete(`read ${file}`);
    return { state: "ok", data };
  } catch (error) {
    reportOnce("read", file, error);
    return { state: "broken", data: lastGood.get(root) ?? null, error };
  }
};

const failed = (
  root: string,
  file: string,
  error: unknown,
): ProjectFileState => {
  if (isMissing(error)) {
    lastGood.delete(root);
    return { state: "missing" };
  }
  reportOnce("read", file, error);
  return { state: "broken", data: lastGood.get(root) ?? null, error };
};

export const readProjectFile = async (
  root: string,
): Promise<ProjectFileState> => {
  const file = path.join(root, PROJECT_FILE);
  try {
    return settle(root, file, await retryInUse(() => readFile(file, "utf8")));
  } catch (error) {
    return failed(root, file, error);
  }
};

export const readProjectFileSync = (root: string): ProjectFileState => {
  const file = path.join(root, PROJECT_FILE);
  try {
    return settle(root, file, readFileSync(file, "utf8"));
  } catch (error) {
    return failed(root, file, error);
  }
};

/** What to show: the file, or the last version read whole when it is broken. */
export const viewProjectFile = async (
  root: string,
): Promise<ProjectFile | null> => {
  const read = await readProjectFile(root);
  return read.state === "missing" ? null : read.data;
};

export const isOwnProjectWrite = (file: string, content: string): boolean =>
  ownWrites.get(file) === content;

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];

const numbers = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!isRecord(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "number" && Number.isFinite(entry)) out[key] = entry;
  }
  return out;
};

const sizes = (value: unknown): Record<string, VariantSize> => {
  const out: Record<string, VariantSize> = {};
  if (!isRecord(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const { width, height, mtime } = entry;
    if (
      typeof width === "number" &&
      typeof height === "number" &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      height > 0
    ) {
      out[key] =
        typeof mtime === "number" && Number.isFinite(mtime)
          ? { width, height, mtime }
          : { width, height };
    }
  }
  return out;
};

export const toSection = (value: unknown): VariantData => {
  const raw = isRecord(value) ? value : {};
  return {
    order: strings(raw.order),
    widths: numbers(raw.widths),
    heights: sizes(raw.heights),
    notes: Array.isArray(raw.notes) ? raw.notes : [],
  };
};

export const pageEntries = (data: ProjectFile): Record<string, unknown>[] =>
  Array.isArray(data.pages) ? data.pages.filter(isRecord) : [];

/** Where a page's data lives: the file itself for the root page, else its entry. */
const holderOf = (
  data: ProjectFile,
  page: string,
): Record<string, unknown> | null =>
  page ? (pageEntries(data).find((entry) => entry.dir === page) ?? null) : data;

/** A page's data as read, with every part present. */
export const readSection = (
  data: ProjectFile | null,
  page: string,
): VariantData => {
  const holder = data ? holderOf(data, page) : null;
  return toSection(holder?.variants);
};

/**
 * A page's data to change in place, written back by `updateProjectFile`. Null
 * for a page the file does not list: its folder is not a page.
 */
export const editSection = (
  data: ProjectFile,
  page: string,
): VariantData | null => {
  const holder = holderOf(data, page);
  if (!holder) return null;
  const current = toSection(holder.variants);
  holder.variants = current;
  return current;
};

/**
 * A copied file gets a new modification time, which would make every height
 * measured on the original look out of date; the copy keeps them undated.
 */
export const forgetHeightDates = (data: ProjectFile): void => {
  for (const holder of [data, ...pageEntries(data)]) {
    const variants = holder.variants;
    if (!isRecord(variants) || !isRecord(variants.heights)) continue;
    for (const size of Object.values(variants.heights)) {
      if (isRecord(size)) delete size.mtime;
    }
  }
};

/** The order, the widths or a project's name changed what its card shows. */
export const markArranged = (data: ProjectFile): void => {
  data.arrangedAt = new Date().toISOString();
};

const KEY_ORDER = [
  "version",
  "name",
  "kind",
  "layout",
  "createdAt",
  "updatedAt",
  "arrangedAt",
  "rootName",
  "pagesEnabled",
  "variants",
  "pages",
];

/** The same fields in the same place every time, so a diff of the file reads well. */
export const orderedFields = (data: ProjectFile): ProjectFile => {
  const out: ProjectFile = {};
  for (const key of KEY_ORDER) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  for (const [key, value] of Object.entries(data)) {
    if (!(key in out)) out[key] = value;
  }
  return out;
};

/** Compared with every page's data filled in, so filling it in alone writes nothing. */
const fingerprint = (data: ProjectFile): string => {
  const copy: ProjectFile = structuredClone(data);
  copy.variants = toSection(copy.variants);
  for (const entry of pageEntries(copy))
    entry.variants = toSection(entry.variants);
  return JSON.stringify(orderedFields(copy));
};

/**
 * Every change reads the file, edits it and writes it back, one after another
 * per project: two at once would start from the same state and the later
 * write would drop the earlier change. A broken file is never written over,
 * since a fresh one would lose everything it held. Nothing is written when
 * the change leaves the file as it was.
 */
export const updateProjectFile = <T>(
  root: string,
  change: (data: ProjectFile) => T | Promise<T>,
): Promise<T> => {
  const run = (queues.get(root) ?? Promise.resolve()).then(async () => {
    const current = await readProjectFile(root);
    if (current.state === "broken") {
      throw new ConflictError(DAMAGED_MESSAGE, { cause: current.error });
    }
    const data: ProjectFile =
      current.state === "ok" ? structuredClone(current.data) : {};
    const before = fingerprint(data);
    const result = await change(data);
    if (fingerprint(data) !== before) {
      if (data.version === undefined) data.version = VERSION;
      const next = orderedFields(data);
      await mkdir(root, { recursive: true });
      ownWrites.set(path.join(root, PROJECT_FILE), serialize(next));
      await writeJson(root, PROJECT_FILE, next);
      lastGood.set(root, next);
    }
    return result;
  });
  /** The caller gets the failure from `run`; the queue only keeps the order. */
  const guarded = run.catch(() => {});
  queues.set(root, guarded);
  void guarded.then(() => {
    if (queues.get(root) === guarded) queues.delete(root);
  });
  return run;
};

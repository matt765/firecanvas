import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { retryInUse } from "@/utils/project-writes";
import { isValidVariantFile, variantDir, writeJson } from "@/utils/projects";

export const NOTES_FILE = "_notes.json";

const NOTES_VERSION = 1;
const MAX_NOTE_TEXT = 5000;
const MAX_ANCHOR_TEXT = 120;
const MAX_SELECTOR = 1000;

interface NoteAnchor {
  selector: string;
  text: string;
}

export interface Note {
  id: string;
  file: string;
  x: number;
  y: number;
  width: number;
  text: string;
  anchor: NoteAnchor | null;
  done: boolean;
  createdAt: string;
}

export interface NoteInput {
  file: string;
  x: number;
  y: number;
  width: number;
  text: string;
  anchor: NoteAnchor | null;
}

export interface NotePatch {
  text?: string;
  x?: number;
  y?: number;
  done?: boolean;
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isAnchor = (value: unknown): value is NoteAnchor => {
  if (!value || typeof value !== "object") return false;
  const { selector, text } = value as Record<string, unknown>;
  return typeof selector === "string" && typeof text === "string";
};

const isNote = (value: unknown): value is Note => {
  if (!value || typeof value !== "object") return false;
  const note = value as Record<string, unknown>;
  return (
    typeof note.id === "string" &&
    typeof note.file === "string" &&
    isFiniteNumber(note.x) &&
    isFiniteNumber(note.y) &&
    isFiniteNumber(note.width) &&
    typeof note.text === "string" &&
    (note.anchor === null || isAnchor(note.anchor)) &&
    typeof note.done === "boolean" &&
    typeof note.createdAt === "string"
  );
};

const checkText = (value: unknown): string | { error: string } => {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < 1) return { error: "Note text must not be empty" };
  if (text.length > MAX_NOTE_TEXT) {
    return { error: `Note text must be at most ${MAX_NOTE_TEXT} characters` };
  }
  return text;
};

const checkAnchor = (value: unknown): NoteAnchor | null | { error: string } => {
  if (value === undefined || value === null) return null;
  if (!isAnchor(value) || value.selector.trim().length < 1) {
    return { error: "Anchor must hold a selector and a text" };
  }
  if (value.selector.length > MAX_SELECTOR) {
    return {
      error: `Anchor selector must be at most ${MAX_SELECTOR} characters`,
    };
  }
  return {
    selector: value.selector,
    text: value.text.slice(0, MAX_ANCHOR_TEXT),
  };
};

/** Checks a body sent to create a note; a string is the reason it was refused. */
export const parseNoteInput = (body: unknown): NoteInput | string => {
  if (!body || typeof body !== "object") return "Expected a JSON object";
  const fields = body as Record<string, unknown>;

  if (typeof fields.file !== "string" || !isValidVariantFile(fields.file)) {
    return "Invalid file";
  }
  if (
    !isFiniteNumber(fields.x) ||
    !isFiniteNumber(fields.y) ||
    !isFiniteNumber(fields.width)
  ) {
    return "Expected finite numbers for x, y and width";
  }
  if (fields.width <= 0) return "Width must be greater than zero";

  const text = checkText(fields.text);
  if (typeof text !== "string") return text.error;
  const anchor = checkAnchor(fields.anchor);
  if (anchor && "error" in anchor) return anchor.error;

  return {
    file: fields.file,
    x: Math.round(fields.x),
    y: Math.round(fields.y),
    width: Math.round(fields.width),
    text,
    anchor,
  };
};

/** Checks a body sent to change a note; a string is the reason it was refused. */
export const parseNotePatch = (body: unknown): NotePatch | string => {
  if (!body || typeof body !== "object") return "Expected a JSON object";
  const fields = body as Record<string, unknown>;
  const patch: NotePatch = {};

  if (fields.text !== undefined) {
    const text = checkText(fields.text);
    if (typeof text !== "string") return text.error;
    patch.text = text;
  }
  for (const key of ["x", "y"] as const) {
    if (fields[key] === undefined) continue;
    const value = fields[key];
    if (!isFiniteNumber(value)) return `Expected a finite number for ${key}`;
    patch[key] = Math.round(value);
  }
  if (fields.done !== undefined) {
    if (typeof fields.done !== "boolean") return "Expected a boolean for done";
    patch.done = fields.done;
  }

  if (Object.keys(patch).length === 0) {
    return "Expected at least one of text, x, y, done";
  }
  return patch;
};

/** Every page keeps its own notes file, in the folder its variants are in. */
const notesDir = (slug: string, page: string): string | null => {
  const dir = variantDir(slug, page);
  return dir && existsSync(dir) ? dir : null;
};

/**
 * Entries this app cannot read are carried through untouched rather than
 * dropped: the file is also edited by hand and by agents, and a write here
 * must never cost the user a note.
 *
 * A file that is not valid JSON throws instead of reading as empty, so the
 * next write cannot replace what is on disk with a single new note.
 */
const readEntries = async (dir: string): Promise<unknown[]> => {
  let raw: string;
  try {
    raw = await retryInUse(() => readFile(path.join(dir, NOTES_FILE), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ""));
  const notes = (parsed as { notes?: unknown } | null)?.notes;
  if (!Array.isArray(notes)) {
    throw new Error(`${NOTES_FILE} has no "notes" array`);
  }
  return notes;
};

const writeEntries = (dir: string, notes: unknown[]) =>
  writeJson(dir, NOTES_FILE, { version: NOTES_VERSION, notes });

const mutations = new Map<string, Promise<unknown>>();

/**
 * Every change reads the file, edits it and writes it back. Two of them at once
 * would both read the same state and the later write would drop the earlier
 * note, so changes to one project run one after another.
 */
const mutate = <T>(
  dir: string,
  change: (entries: unknown[]) => { entries: unknown[] | null; result: T },
): Promise<T> => {
  const run = (mutations.get(dir) ?? Promise.resolve()).then(async () => {
    const { entries, result } = change(await readEntries(dir));
    if (entries) await writeEntries(dir, entries);
    return result;
  });
  /** The caller gets the failure from `run`; the queue only keeps the order. */
  const guarded = run.catch(() => {});
  mutations.set(dir, guarded);
  void guarded.then(() => {
    if (mutations.get(dir) === guarded) mutations.delete(dir);
  });
  return run;
};

/** Null when the project, or the page's folder, does not exist. */
export const listNotes = async (
  slug: string,
  file?: string,
  page = "",
): Promise<Note[] | null> => {
  const dir = notesDir(slug, page);
  if (!dir) return null;
  const notes = (await readEntries(dir)).filter(isNote);
  return file ? notes.filter((note) => note.file === file) : notes;
};

export type AddNoteResult = Note | "no-project" | "no-variant";

export const addNote = async (
  slug: string,
  input: NoteInput,
  page = "",
): Promise<AddNoteResult> => {
  const dir = notesDir(slug, page);
  if (!dir) return "no-project";
  if (!existsSync(path.join(dir, input.file))) return "no-variant";

  const note: Note = {
    id: randomUUID(),
    ...input,
    done: false,
    createdAt: new Date().toISOString(),
  };
  return mutate(dir, (entries) => ({
    entries: [...entries, note],
    result: note,
  }));
};

/** Null when the project or the note does not exist. */
export const updateNote = async (
  slug: string,
  id: string,
  patch: NotePatch,
  page = "",
): Promise<Note | null> => {
  const dir = notesDir(slug, page);
  if (!dir) return null;

  return mutate(dir, (entries) => {
    const at = entries.findIndex((entry) => isNote(entry) && entry.id === id);
    if (at === -1) return { entries: null, result: null };
    const next: Note = { ...(entries[at] as Note), ...patch };
    const updated = [...entries];
    updated[at] = next;
    return { entries: updated, result: next };
  });
};

/** False when the project or the note does not exist. */
export const deleteNote = async (
  slug: string,
  id: string,
  page = "",
): Promise<boolean> => {
  const dir = notesDir(slug, page);
  if (!dir) return false;

  return mutate(dir, (entries) => {
    const next = entries.filter((entry) => !(isNote(entry) && entry.id === id));
    if (next.length === entries.length) return { entries: null, result: false };
    return { entries: next, result: true };
  });
};

/** Keeps a renamed variant's notes attached to it. */
export const moveNotes = async (
  slug: string,
  from: string,
  to: string,
  page = "",
): Promise<void> => {
  const dir = notesDir(slug, page);
  if (!dir || from === to) return;

  await mutate(dir, (entries) => {
    let moved = false;
    const next = entries.map((entry) => {
      if (!isNote(entry) || entry.file !== from) return entry;
      moved = true;
      return { ...entry, file: to };
    });
    return { entries: moved ? next : null, result: undefined };
  });
};

/**
 * Every page keeps its own file, so a moved variant's notes change files. They
 * are written to the new one first: a failure halfway leaves a note twice
 * rather than nowhere. Only the notes carried over leave the old file, so one
 * added meanwhile stays.
 */
export const moveNotesToPage = async (
  slug: string,
  file: string,
  from: string,
  to: string,
): Promise<void> => {
  const source = notesDir(slug, from);
  const target = notesDir(slug, to);
  if (!source || !target || source === target) return;

  const notes = (await readEntries(source)).filter(
    (entry): entry is Note => isNote(entry) && entry.file === file,
  );
  if (notes.length === 0) return;

  const ids = new Set(notes.map((note) => note.id));
  await mutate(target, (entries) => ({
    entries: [...entries, ...notes],
    result: undefined,
  }));
  await mutate(source, (entries) => ({
    entries: entries.filter((entry) => !(isNote(entry) && ids.has(entry.id))),
    result: undefined,
  }));
};

/** A duplicate gets its own copy of every note of the original, under new ids. */
export const copyNotes = async (
  slug: string,
  from: string,
  to: string,
  page = "",
): Promise<void> => {
  const dir = notesDir(slug, page);
  if (!dir || from === to) return;

  await mutate(dir, (entries) => {
    const copies = entries
      .filter((entry): entry is Note => isNote(entry) && entry.file === from)
      .map((note) => ({ ...note, id: randomUUID(), file: to }));
    return {
      entries: copies.length > 0 ? [...entries, ...copies] : null,
      result: undefined,
    };
  });
};

/** A deleted variant takes its notes along, so a new file of that name starts clean. */
export const dropNotes = async (
  slug: string,
  file: string,
  page = "",
): Promise<void> => {
  const dir = notesDir(slug, page);
  if (!dir) return;

  await mutate(dir, (entries) => {
    const next = entries.filter(
      (entry) => !(isNote(entry) && entry.file === file),
    );
    return {
      entries: next.length === entries.length ? null : next,
      result: undefined,
    };
  });
};

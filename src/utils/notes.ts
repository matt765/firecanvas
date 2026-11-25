import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import {
  editSection,
  readProjectFile,
  readSection,
  updateProjectFile,
} from "@/utils/project-file";
import { ConflictError, projectDir } from "@/utils/project-meta";
import { isValidVariantFile, variantDir } from "@/utils/projects";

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

/** A page's notes are kept with the page; the folder only has to exist. */
const notesDir = (slug: string, page: string): string | null => {
  const dir = variantDir(slug, page);
  return dir && existsSync(dir) ? dir : null;
};

const NOT_A_PAGE =
  "That folder is not a page of the project, so its notes cannot be kept.";

/**
 * Entries this app cannot read are carried through untouched rather than
 * dropped: the file is also edited by hand and by agents, and a write here
 * must never cost the user a note. A project file that cannot be read is an
 * error here: the canvas then keeps the notes it last showed, until the file
 * is fixed.
 */
const readEntries = async (slug: string, page: string): Promise<unknown[]> => {
  const root = projectDir(slug);
  if (!root) return [];
  const read = await readProjectFile(root);
  if (read.state === "missing") return [];
  if (read.state === "broken") throw read.error;
  return readSection(read.data, page).notes;
};

/** Reads, edits and writes back in one step, one change after another per project. */
const mutate = async <T>(
  slug: string,
  page: string,
  change: (entries: unknown[]) => { entries: unknown[] | null; result: T },
): Promise<T> => {
  const root = projectDir(slug);
  if (!root) throw new ConflictError(NOT_A_PAGE);
  return updateProjectFile(root, (data) => {
    const section = editSection(data, page);
    if (!section) throw new ConflictError(NOT_A_PAGE);
    const { entries, result } = change(section.notes);
    if (entries) section.notes = entries;
    return result;
  });
};

/** Null when the project, or the page's folder, does not exist. */
export const listNotes = async (
  slug: string,
  file?: string,
  page = "",
): Promise<Note[] | null> => {
  const dir = notesDir(slug, page);
  if (!dir) return null;
  const notes = (await readEntries(slug, page)).filter(isNote);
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
  return mutate(slug, page, (entries) => ({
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

  return mutate(slug, page, (entries) => {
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

  return mutate(slug, page, (entries) => {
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

  await mutate(slug, page, (entries) => {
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
 * Every page keeps its own notes, so a moved variant's notes change pages. Both
 * pages live in the one project file, so they move in a single write: never
 * twice, never nowhere.
 */
export const moveNotesToPage = async (
  slug: string,
  file: string,
  from: string,
  to: string,
): Promise<void> => {
  const root = projectDir(slug);
  if (!root || !notesDir(slug, from) || !notesDir(slug, to) || from === to) {
    return;
  }
  await updateProjectFile(root, (data) => {
    const source = editSection(data, from);
    const target = editSection(data, to);
    if (!source || !target) return;
    const moving = source.notes.filter(
      (entry): entry is Note => isNote(entry) && entry.file === file,
    );
    if (moving.length === 0) return;
    const ids = new Set(moving.map((note) => note.id));
    target.notes = [...target.notes, ...moving];
    source.notes = source.notes.filter(
      (entry) => !(isNote(entry) && ids.has(entry.id)),
    );
  });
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

  await mutate(slug, page, (entries) => {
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

  await mutate(slug, page, (entries) => {
    const next = entries.filter(
      (entry) => !(isNote(entry) && entry.file === file),
    );
    return {
      entries: next.length === entries.length ? null : next,
      result: undefined,
    };
  });
};

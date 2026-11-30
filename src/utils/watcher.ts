import {
  existsSync,
  type FSWatcher,
  readdirSync,
  readFileSync,
  statSync,
  watch,
} from "node:fs";
import path from "node:path";

import {
  isOwnProjectWrite,
  PROJECT_FILE,
  type ProjectFile,
  readProjectFileSync,
} from "@/utils/project-file";
import { compareProjectFiles } from "@/utils/project-file-diff";
import { isMissing, metaFromFile, reportOnce } from "@/utils/project-meta";
import {
  isValidSlug,
  type ProjectMeta,
  PROJECTS_DIR,
  readPages,
  registeredPages,
  shownPages,
  withDefaultLayout,
} from "@/utils/projects";
import { THUMBS_FOLDER } from "@/utils/thumb-cache";
import { TRASH_FOLDER } from "@/utils/trash";

type Listener = (slug: string | null) => void;
/** `page` is `""` for the notes kept in the project folder itself. */
type NotesListener = (slug: string, page: string) => void;

const ROOT_KEY = "";
const DEBOUNCE_MS = 150;
/** A file written without pause still gets reported this often. */
const MAX_WAIT_MS = 1000;
/** Picks the watcher back up after the projects folder itself failed. */
const RESTART_MS = 1000;

const listeners = new Set<Listener>();
const notesListeners = new Set<NotesListener>();
const watchers = new Map<string, FSWatcher>();
/**
 * Keyed `<slug>/<dir>`. Kept apart from `watchers`, which `syncWatchers` prunes
 * down to the project folders it finds at the top level.
 */
const pageWatchers = new Map<string, FSWatcher>();
/** Projects whose page folders must stay unwatched, see `pauseProject`. */
const paused = new Set<string>();
const pending = new Set<string | null>();
const pendingNotes = new Map<string, { slug: string; page: string }>();
/** Keyed by the full path of a project file, holding its project's slug. */
const pendingFiles = new Map<string, string>();
/** What each project file held when it was last looked at, to tell what changed. */
const lastSeen = new Map<string, ProjectFile | null>();
let timer: ReturnType<typeof setTimeout> | null = null;
let restartTimer: ReturnType<typeof setTimeout> | null = null;
/** When the first event of the burst being coalesced arrived. */
let burstStart = 0;

/**
 * Waits until the events have been quiet for DEBOUNCE_MS, counted from the
 * latest one, but never longer than MAX_WAIT_MS past the first of the burst.
 */
const arm = (): void => {
  const now = Date.now();
  if (timer) clearTimeout(timer);
  else burstStart = now;
  const left = Math.max(0, burstStart + MAX_WAIT_MS - now);
  timer = setTimeout(flush, Math.min(DEBOUNCE_MS, left));
};

const flush = (): void => {
  timer = null;
  for (const [file, slug] of pendingFiles) reportProjectFile(file, slug);
  pendingFiles.clear();
  const changed = [...pending];
  const changedNotes = [...pendingNotes.values()];
  pending.clear();
  pendingNotes.clear();
  /** A changed project file or a new page folder can change what to watch. */
  for (const slug of changed) {
    if (slug !== null) syncPageWatchers(slug);
  }
  for (const slug of changed) {
    for (const listener of listeners) listener(slug);
  }
  for (const { slug, page } of changedNotes) {
    for (const listener of notesListeners) listener(slug, page);
  }
};

/**
 * A single save fires fs.watch twice on Windows and arrives mostly as "rename"
 * rather than "change", so events are coalesced instead of acted on directly.
 */
const schedule = (slug: string | null): void => {
  pending.add(slug);
  arm();
};

const scheduleNotes = (slug: string, page = ""): void => {
  pendingNotes.set(`${slug}/${page}`, { slug, page });
  arm();
};

/**
 * Checked only when the debounce runs out rather than per event, so a burst of
 * the server's own writes has settled on disk by the time it is compared.
 */
const scheduleProjectFile = (slug: string, file: string): void => {
  pendingFiles.set(file, slug);
  arm();
};

const readRaw = (file: string): string | null => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (!isMissing(error)) console.error(`Could not read ${file}:`, error);
    return null;
  }
};

/**
 * One file holds every part of the project, and each part is reported the way
 * it was when it had a file of its own:
 *
 * - notes go out on their own channel, which leaves the canvas alone, as they
 *   are edited by agents as well as by the server;
 * - the order the server wrote itself is not reported, or the canvas would be
 *   redrawn on the user's own reorder; one rewritten by hand or by an agent is;
 * - measured heights are not reported at all: the canvas measured them;
 * - anything else changes what the project shows.
 */
const reportProjectFile = (file: string, slug: string): void => {
  const raw = readRaw(file);
  const read = readProjectFileSync(path.dirname(file));
  /** Every page hears about it, so each canvas can say its notes cannot be read. */
  if (read.state === "broken") {
    pending.add(slug);
    const known = lastSeen.get(file) ?? read.data;
    scheduleNotes(slug, "");
    for (const page of registeredPages(
      readPages(known ? metaFromFile(known) : null),
    )) {
      if (page) scheduleNotes(slug, page);
    }
    return;
  }
  const now = read.state === "ok" ? read.data : null;
  const before = lastSeen.get(file);
  lastSeen.set(file, now);
  if (before === undefined) {
    pending.add(slug);
    return;
  }
  const change = compareProjectFiles(before, now);
  for (const page of change.notes) scheduleNotes(slug, page);
  const own = raw !== null && isOwnProjectWrite(file, raw);
  if (change.other || (change.order && !own)) pending.add(slug);
};

const isProjectFile = (name: string | Buffer | null): boolean => {
  return name === PROJECT_FILE;
};

/**
 * The temporary files the server writes the project file through before
 * renaming them over it. A platform that reports no name still notifies: a
 * missed change is worse than a reload.
 */
const isOwnWrite = (name: string | Buffer | null): boolean => {
  return typeof name === "string" && name.startsWith(`${PROJECT_FILE}.`);
};

/**
 * Windows also reports a file created inside a project as a "change" of that
 * project's folder on the top level. The project's own watcher already covers
 * it, and passing it on would undo the filtering done there.
 */
const isProjectTouch = (
  event: string,
  name: string | Buffer | null,
): boolean => {
  return event === "change" && typeof name === "string" && watchers.has(name);
};

/** The same thing one level down: a file created in a page folder. */
const isPageTouch = (
  slug: string,
  event: string,
  name: string | Buffer | null,
): boolean => {
  return (
    event === "change" &&
    typeof name === "string" &&
    pageWatchers.has(`${slug}/${name}`)
  );
};

/**
 * And for a helper folder, one that is not a page of the project at all:
 * nothing in it is shown, so a file written there changes nothing.
 */
const isHelperTouch = (
  slug: string,
  event: string,
  name: string | Buffer | null,
): boolean => {
  if (event !== "change" || typeof name !== "string") return false;
  let isFolder = false;
  try {
    isFolder = statSync(path.join(PROJECTS_DIR, slug, name)).isDirectory();
  } catch (error) {
    if (!isMissing(error)) console.error(`Could not read ${name}:`, error);
    return false;
  }
  if (!isFolder) return false;
  return !registeredPages(readPages(readMetaSync(slug))).includes(name);
};

const folderIds = new WeakMap<FSWatcher, bigint | null>();

const folderId = (folder: string): bigint | null => {
  try {
    return statSync(folder, { bigint: true }).ino;
  } catch (error) {
    if (!isMissing(error)) console.error(`Could not read ${folder}:`, error);
    return null;
  }
};

/**
 * On Linux and macOS a watcher stays on a removed folder rather than on the
 * one made again under its name, so a folder that is not the watched one any
 * more gets a new watcher.
 */
const isStale = (watcher: FSWatcher, folder: string): boolean => {
  const id = folderId(folder);
  return id !== null && folderIds.get(watcher) !== id;
};

/**
 * A project is one flat level deep, and so is each of its pages, so a watcher
 * per directory covers the tree without `recursive: true`, which is
 * unsupported on Linux. Subfolders that are not registered pages are helper
 * folders and are not watched.
 */
const watchProject = (slug: string): void => {
  const folder = path.join(PROJECTS_DIR, slug);
  const current = watchers.get(slug);
  if (current) {
    if (!isStale(current, folder)) return;
    current.close();
    watchers.delete(slug);
    schedule(slug);
  }
  try {
    const file = path.join(folder, PROJECT_FILE);
    const seen = readProjectFileSync(folder);
    lastSeen.set(file, seen.state === "ok" ? seen.data : null);
    const watcher = watch(folder, (event, name) => {
      if (isProjectFile(name)) {
        scheduleProjectFile(slug, file);
        return;
      }
      if (isOwnWrite(name) || isPageTouch(slug, event, name)) return;
      if (isHelperTouch(slug, event, name)) return;
      schedule(slug);
    });
    /**
     * A folder deleted while watched fails with EPERM on Windows. The project
     * is watched again by the next `syncWatchers` if the folder is still there.
     */
    watcher.on("error", (error) => {
      console.error(`Stopped watching the project ${slug}:`, error);
      watcher.close();
      if (watchers.get(slug) === watcher) watchers.delete(slug);
      schedule(slug);
    });
    watchers.set(slug, watcher);
    folderIds.set(watcher, folderId(folder));
  } catch (error) {
    if (!isMissing(error)) {
      reportOnce("read", path.join(PROJECTS_DIR, slug), error);
    }
    return;
  }
  syncPageWatchers(slug);
};

/** A broken file still names the pages it last held whole, so they stay watched. */
const readMetaSync = (slug: string): ProjectMeta | null => {
  const read = readProjectFileSync(path.join(PROJECTS_DIR, slug));
  if (read.state === "missing" || !read.data) return null;
  return withDefaultLayout(metaFromFile(read.data));
};

const closePageWatcher = (key: string): void => {
  pageWatchers.get(key)?.close();
  pageWatchers.delete(key);
};

/**
 * Watches the folder of every page the project shows, and stops watching the
 * ones it no longer does - turned off, removed, or gone from disk.
 */
const syncPageWatchers = (slug: string): void => {
  const wanted = new Set<string>();
  if (watchers.has(slug) && !paused.has(slug)) {
    for (const page of shownPages(readMetaSync(slug))) {
      if (page && existsSync(path.join(PROJECTS_DIR, slug, page))) {
        wanted.add(page);
      }
    }
  }

  for (const key of [...pageWatchers.keys()]) {
    const [owner, page] = key.split("/");
    if (owner === slug && !wanted.has(page)) closePageWatcher(key);
  }

  for (const page of wanted) {
    const key = `${slug}/${page}`;
    const folder = path.join(PROJECTS_DIR, slug, page);
    const current = pageWatchers.get(key);
    if (current && !isStale(current, folder)) continue;
    if (current) closePageWatcher(key);
    try {
      /** A page folder holds variants only; its data is in the project file. */
      const watcher = watch(folder, () => {
        schedule(slug);
      });
      /** A folder deleted by hand must not leave a dead watcher behind. */
      watcher.on("error", (error) => {
        console.error(`Stopped watching the page ${key}:`, error);
        closePageWatcher(key);
        schedule(slug);
      });
      pageWatchers.set(key, watcher);
      folderIds.set(watcher, folderId(folder));
    } catch (error) {
      console.error(`Could not watch the page ${key}:`, error);
    }
  }
};

const syncWatchers = (): void => {
  let entries;
  try {
    entries = readdirSync(PROJECTS_DIR, { withFileTypes: true });
  } catch (error) {
    if (!isMissing(error)) reportOnce("read", PROJECTS_DIR, error);
    return;
  }

  const present = new Set<string>();
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidSlug(entry.name)) continue;
    present.add(entry.name);
    watchProject(entry.name);
  }

  for (const [slug, watcher] of watchers) {
    if (slug === ROOT_KEY || present.has(slug)) continue;
    watcher.close();
    watchers.delete(slug);
    syncPageWatchers(slug);
  }
};

const start = (): void => {
  if (watchers.size > 0 || !existsSync(PROJECTS_DIR)) return;
  try {
    const watcher = watch(PROJECTS_DIR, (event, name) => {
      /**
       * Removing the whole folder reports every file in it on the way out, and
       * the folder going away is not always an error, so it is checked here.
       */
      if (!existsSync(PROJECTS_DIR)) {
        if (watchers.get(ROOT_KEY) !== watcher) return;
        stop();
        scheduleRestart();
        return;
      }
      /** The picture cache and the trash are the app's own and change no project. */
      if (name === THUMBS_FOLDER || name === TRASH_FOLDER) return;
      syncWatchers();
      if (isProjectTouch(event, name)) return;
      schedule(null);
    });
    /**
     * The projects folder failing - removed, or locked on Windows - takes
     * every watcher down with it; they are started again once it is back.
     */
    watcher.on("error", (error) => {
      console.error(`Stopped watching ${PROJECTS_DIR}:`, error);
      stop();
      scheduleRestart();
    });
    watchers.set(ROOT_KEY, watcher);
  } catch (error) {
    reportOnce("read", PROJECTS_DIR, error);
    scheduleRestart();
    return;
  }
  syncWatchers();
};

/** One pending attempt at a time, however many failures asked for it. */
const scheduleRestart = (): void => {
  if (restartTimer) return;
  restartTimer = setTimeout(() => {
    restartTimer = null;
    restart();
  }, RESTART_MS);
};

/** Keeps trying while anyone listens and the projects folder is missing. */
const restart = (): void => {
  if (!hasListeners() || watchers.size > 0) return;
  start();
  if (watchers.size === 0) {
    scheduleRestart();
    return;
  }
  schedule(null);
};

const stop = (): void => {
  for (const watcher of watchers.values()) watcher.close();
  watchers.clear();
  for (const watcher of pageWatchers.values()) watcher.close();
  pageWatchers.clear();
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  pending.clear();
  pendingNotes.clear();
  pendingFiles.clear();
  lastSeen.clear();
};

const hasListeners = (): boolean => {
  return listeners.size > 0 || notesListeners.size > 0;
};

const addListener = <T>(set: Set<T>, listener: T): (() => void) => {
  if (!hasListeners()) start();
  set.add(listener);

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    set.delete(listener);
    if (!hasListeners()) stop();
  };
};

/**
 * Windows refuses to rename a folder while a subfolder of it is being watched
 * (EPERM), so the project's page watchers are let go until the returned
 * function is called. Resuming picks up the project under whatever slug it
 * now has.
 */
export const pauseProject = (slug: string): (() => void) => {
  paused.add(slug);
  syncPageWatchers(slug);

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    paused.delete(slug);
    if (watchers.size === 0) return;
    syncWatchers();
    syncPageWatchers(slug);
  };
};

export const subscribe = (listener: Listener): (() => void) => {
  return addListener(listeners, listener);
};

/**
 * Fires with the project's slug whenever a notes file changes on disk, and
 * with the page it belongs to - `""` for the one in the project folder.
 */
export const subscribeNotes = (listener: NotesListener): (() => void) => {
  return addListener(notesListeners, listener);
};

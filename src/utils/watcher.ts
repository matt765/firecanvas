import {
  existsSync,
  type FSWatcher,
  readdirSync,
  readFileSync,
  statSync,
  watch,
} from "node:fs";
import path from "node:path";

import { NOTES_FILE } from "@/utils/notes";
import { isMissing, reportOnce } from "@/utils/project-meta";
import {
  isOwnOrderWrite,
  isValidSlug,
  ORDER_FILE,
  type ProjectMeta,
  PROJECTS_DIR,
  readPages,
  registeredPages,
  shownPages,
  withDefaultLayout,
} from "@/utils/projects";
import { THUMBS_FOLDER } from "@/utils/thumb-cache";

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
/** Keyed by the full path of an `_order.json`, holding its project's slug. */
const pendingOrders = new Map<string, string>();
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
  for (const [file, slug] of pendingOrders) {
    if (!isOwnOrder(file)) pending.add(slug);
  }
  pendingOrders.clear();
  const changed = [...pending];
  const changedNotes = [...pendingNotes.values()];
  pending.clear();
  pendingNotes.clear();
  /** A changed `_meta.json` or a new page folder can change what to watch. */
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
const scheduleOrder = (slug: string, file: string): void => {
  pendingOrders.set(file, slug);
  arm();
};

/**
 * The server writes the index itself, so reporting it back would redraw the
 * canvas on the user's own reorder. Only an index that holds exactly what the
 * server last wrote is its own; one rewritten by hand or by an agent, or gone,
 * is reported like any other change.
 */
const isOwnOrder = (file: string): boolean => {
  try {
    return isOwnOrderWrite(file, readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`Could not read ${file}:`, error);
    return false;
  }
};

const isOrderFile = (name: string | Buffer | null): boolean => {
  return name === ORDER_FILE;
};

/**
 * The temporary files the server writes the index through before renaming
 * them over it. A platform that reports no name still notifies: a missed
 * change is worse than a reload.
 */
const isOwnWrite = (name: string | Buffer | null): boolean => {
  return typeof name === "string" && name.startsWith(ORDER_FILE);
};

/**
 * Notes are edited by agents as well as by the server, so they are reported
 * on their own channel that carries the notes and leaves the canvas alone.
 */
const isNotesFile = (name: string | Buffer | null): boolean => {
  return typeof name === "string" && name.startsWith(NOTES_FILE);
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
    const watcher = watch(folder, (event, name) => {
      if (isNotesFile(name)) {
        scheduleNotes(slug);
        return;
      }
      if (isOrderFile(name)) {
        scheduleOrder(slug, path.join(PROJECTS_DIR, slug, ORDER_FILE));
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

const readMetaSync = (slug: string): ProjectMeta | null => {
  try {
    const raw = readFileSync(
      path.join(PROJECTS_DIR, slug, "_meta.json"),
      "utf8",
    );
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return withDefaultLayout(parsed as ProjectMeta);
  } catch (error) {
    if (!isMissing(error)) {
      reportOnce("read", path.join(PROJECTS_DIR, slug, "_meta.json"), error);
    }
    return null;
  }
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
      const watcher = watch(folder, (_event, name) => {
        if (isNotesFile(name)) {
          scheduleNotes(slug, page);
          return;
        }
        if (isOrderFile(name)) {
          scheduleOrder(slug, path.join(folder, ORDER_FILE));
          return;
        }
        if (isOwnWrite(name)) return;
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
      /** The picture cache is the app's own and changes no project. */
      if (name === THUMBS_FOLDER) return;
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
  pendingOrders.clear();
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

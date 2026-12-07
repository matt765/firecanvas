import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { captureWithBrowser } from "@/utils/cdp-client";
import { config } from "@/utils/load-config";
import { PROJECTS_DIR } from "@/utils/projects";

const run = promisify(execFile);

/** A page that will not render in this long is not worth holding the queue for. */
const SHOT_TIMEOUT_MS = 20000;

/** The card is small; half a pixel per pixel keeps the file light. */
const SHOT_SCALE = 0.5;

/**
 * Standard install locations only. Nothing here walks the disk looking for a
 * browser - the list is fixed, every entry is a path a Chromium install puts
 * itself at, and a miss simply means the feature stays off.
 */
const candidates = (): string[] => {
  const env = (name: string) => process.env[name] ?? "";

  if (process.platform === "win32") {
    const roots = [
      env("PROGRAMFILES"),
      env("PROGRAMFILES(X86)"),
      env("LOCALAPPDATA"),
    ].filter(Boolean);
    const apps = [
      ["Google", "Chrome", "Application", "chrome.exe"],
      ["Microsoft", "Edge", "Application", "msedge.exe"],
      ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
      ["Chromium", "Application", "chrome.exe"],
    ];
    return roots.flatMap((root) => apps.map((app) => path.join(root, ...app)));
  }

  if (process.platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ];
  }

  return [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/usr/bin/brave-browser",
    "/snap/bin/chromium",
  ];
};

let found: string | null | undefined;

/** Looked for once per run, unless `again` asks for a fresh look. */
export const findBrowser = (again = false): string | null => {
  if (again || found === undefined) {
    found = candidates().find((file) => existsSync(file)) ?? null;
  }
  return found;
};

/** Forgets the remembered answer, for when the user asks to look again. */
export const findBrowserAgain = (): string | null => findBrowser(true);

export type ThumbnailEngine = "own-browser" | "installed-chromium";

export const THUMBNAIL_ENGINE_COOKIE = "firecanvas.thumbnailEngine";

/**
 * The choice made in the settings drawer, kept in a cookie so the server sees
 * it too. Without one the config decides.
 */
export const thumbnailEngine = (choice?: string): ThumbnailEngine => {
  if (choice === "own-browser" || choice === "installed-chromium") {
    return choice;
  }
  return config.thumbnails.autoDetectBrowser
    ? "installed-chromium"
    : "own-browser";
};

/**
 * True only when the engine asks for it and a browser is actually there. A
 * machine without one behaves exactly as if the setting were off, which is why
 * nothing downstream has to handle a third case.
 */
export const serverShotsEnabled = (
  engine: ThumbnailEngine = thumbnailEngine(),
): boolean => {
  return engine === "installed-chromium" && findBrowser() !== null;
};

export type ShotQueue = "thumbnail" | "export";

const queues: Record<ShotQueue, { tail: Promise<unknown> }> = {
  thumbnail: { tail: Promise.resolve() },
  export: { tail: Promise.resolve() },
};

/**
 * One browser at a time per queue. A page of twenty tiles asks for twenty
 * pictures at once, and twenty browsers starting together would take the
 * machine down. An exported picture has its own queue, so it never waits
 * behind the thumbnails. Runs also collided over the working directory when
 * they shared one, which is why each run gets its own and takes it away
 * afterwards.
 */
const serialise = <T>(name: ShotQueue, work: () => Promise<T>): Promise<T> => {
  const queue = queues[name];
  const next = queue.tail.then(work, work);
  queue.tail = next.catch(() => {});
  return next;
};

let runCounter = 0;

const BROWSER_FLAGS = [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--mute-audio",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-extensions",
  "--disable-background-networking",
];

/** A browser ending still holds these files for a moment, on Windows above all. */
const removeProfile = async (dir: string): Promise<void> => {
  try {
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 200,
    });
  } catch (error) {
    console.error("Could not remove a browser profile:", error);
  }
};

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    console.error(`Could not check process ${pid}:`, error);
    return true;
  }
};

let swept = false;

/**
 * Profiles of runs that died before they could tidy up, such as when the server
 * was stopped halfway. Another server on the same folder may be mid-shot, so
 * only a profile whose process is gone is taken.
 */
const sweepProfiles = async (root: string): Promise<void> => {
  if (swept) return;
  swept = true;
  try {
    const entries = await readdir(root);
    const stale = entries.filter((name) => {
      const owner = /^(\d+)-\d+$/.exec(name)?.[1];
      return owner !== undefined && !isRunning(Number(owner));
    });
    await Promise.all(
      stale.map((name) => removeProfile(path.join(root, name))),
    );
  } catch (error) {
    console.error("Could not look through the browser profiles:", error);
  }
};

/** The screen an address asks to be laid out on, if it names one. */
const screenOf = (pageUrl: string): number | null =>
  Number(new URL(pageUrl).searchParams.get("vh")) || null;

/**
 * Renders one page and hands back the PNG bytes, or null if anything at all
 * went wrong - a failed picture must leave the caller with the same options it
 * had before asking.
 *
 * An address that names a screen gets a page taller than that screen in one
 * picture, at any width. Without one this is a photograph of a window, which
 * Chromium will not make narrower than about 500 px; thumbnails of pages are
 * drawn this way.
 */
export const shoot = async (
  pageUrl: string,
  width: number,
  height: number,
  options: {
    scale?: number;
    timeoutMs?: number;
    queue?: ShotQueue;
    /** Stops the run, or skips it while it still waits in the queue. */
    signal?: AbortSignal;
  } = {},
): Promise<Uint8Array<ArrayBuffer> | null> => {
  const {
    scale = SHOT_SCALE,
    timeoutMs = SHOT_TIMEOUT_MS,
    queue = "thumbnail",
    signal,
  } = options;
  const browser = findBrowser();
  if (!browser) return null;

  return serialise(queue, async () => {
    if (signal?.aborted) return null;
    const work = path.join(
      PROJECTS_DIR,
      "_thumbs",
      ".work",
      `${process.pid}-${runCounter++}`,
    );
    const out = path.join(work, "shot.png");
    const screen = screenOf(pageUrl);

    try {
      await mkdir(work, { recursive: true });
      await sweepProfiles(path.dirname(work));
      if (screen !== null) {
        return await captureWithBrowser(
          browser,
          [
            ...BROWSER_FLAGS,
            `--user-data-dir=${work}`,
            `--force-device-scale-factor=${scale}`,
          ],
          pageUrl,
          { width, screen, height, scale },
          { timeoutMs, signal },
        );
      }
      await run(
        browser,
        [
          ...BROWSER_FLAGS,
          `--user-data-dir=${work}`,
          `--window-size=${width},${height}`,
          `--force-device-scale-factor=${scale}`,
          "--virtual-time-budget=5000",
          `--screenshot=${out}`,
          pageUrl,
        ],
        { timeout: timeoutMs, windowsHide: true, signal },
      );
      return new Uint8Array(await readFile(out));
    } catch (error) {
      console.error("Could not take the browser screenshot:", error);
      return null;
    } finally {
      await removeProfile(work);
    }
  });
};

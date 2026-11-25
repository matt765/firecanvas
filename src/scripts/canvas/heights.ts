import { readProjectData } from "@/scripts/canvas/project-data";
import { PAGE_KEY_SUFFIX } from "@/scripts/canvas/project-keys";
import { apiFetch } from "@/scripts/common/api";

const { slug, page, heights: kept } = readProjectData();

/**
 * Only the canvas ever measures a variant that grows to its content, so each
 * reading is kept with the project, with the width it was taken at: the next
 * visit, in any browser, draws every frame at its page's height from the start,
 * and the project list exports from there.
 */
export let heights: Record<string, number> = {};

/** Where this browser kept the readings before the project did. */
const BROWSER_KEY = "firecanvas.sizes." + slug + PAGE_KEY_SUFFIX;
const SEND_DELAY_MS = 1500;

/** What the project already holds, as `width:height`, so the same reading is not sent twice. */
const known = new Map<string, string>();
let waiting: Record<string, { width: number; height: number }> = {};
let sendTimer: ReturnType<typeof setTimeout> | null = null;
let browserCopy = false;

const readBrowserCopy = (): Record<string, number> => {
  try {
    const raw = JSON.parse(localStorage.getItem(BROWSER_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (error) {
    console.error(error);
    return {};
  }
};

const dropBrowserCopy = () => {
  if (!browserCopy) return;
  browserCopy = false;
  try {
    localStorage.removeItem(BROWSER_KEY);
  } catch (error) {
    console.error(error);
  }
};

/**
 * The project's readings, and once, those this browser kept before: they go to
 * the project the first time their variant is drawn, and the browser's copy is
 * dropped after that.
 */
export const initHeights = () => {
  heights = { ...(kept || {}) };
  const copy = readBrowserCopy();
  for (const [file, height] of Object.entries(copy)) {
    browserCopy = true;
    if (!(heights[file] > 0) && height > 0) heights[file] = height;
  }
};

const send = async () => {
  sendTimer = null;
  const batch = waiting;
  waiting = {};
  if (Object.keys(batch).length === 0) return;
  try {
    const response = await apiFetch(
      "/api/projects/" + encodeURIComponent(slug) + "/heights",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, heights: batch }),
      },
    );
    if (!response.ok) throw new Error("Status " + response.status);
    for (const [file, size] of Object.entries(batch)) {
      known.set(file, size.width + ":" + size.height);
    }
    dropBrowserCopy();
  } catch (error) {
    console.error("Could not save the measured heights", error);
  }
};

/** A height the project holds was measured at the width shown now, or it would not be offered. */
export const rememberHeight = (file: string, width: number, height: number) => {
  if (!file || !(width > 0) || !(height > 0)) return;
  heights[file] = height;
  const key = width + ":" + height;
  if (!known.has(file) && kept && kept[file] === height) known.set(file, key);
  /** A page settling back to what the project holds takes back the reading on its way there. */
  if (known.get(file) === key) {
    delete waiting[file];
    return;
  }
  waiting[file] = { width, height };
  if (!sendTimer) sendTimer = setTimeout(() => void send(), SEND_DELAY_MS);
};

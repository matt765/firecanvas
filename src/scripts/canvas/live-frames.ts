import { stage, wrap } from "@/scripts/canvas/canvas-dom";
import { loadVariant, VARIANT_READY_EVENT } from "@/scripts/canvas/frames";
import { order } from "@/scripts/canvas/order";
import { readProjectData } from "@/scripts/canvas/project-data";

/**
 * A variant loads as it comes into view. Loads go through a queue, nearest the
 * middle of the view first: a zoom out brings dozens of cards into view at
 * once, and loading them all together made the zoom heavy. Fewer go at a time
 * while the canvas moves, so it keeps up.
 */
const LOADING_STILL = 3;
const LOADING_MOVING = 1;
const LOAD_LIMIT_MS = 10000;
const VIEW_MARGIN = "400px";

/**
 * Past this many loaded variants, those out of view for a while are unloaded
 * and load again when they come back into view, so a large project does not
 * hold every page in memory. `canvas.allVariantsAlwaysLoaded` in the config
 * keeps every variant loaded instead, and loads the unseen ones in the
 * background after REST_DELAY_MS.
 */
const KEEP_LIVE = 20;
const UNSEEN_MS = 10000;
const SWEEP_MS = 2000;
const REST_DELAY_MS = 2000;

const { allVariantsAlwaysLoaded } = readProjectData();

/** Seen and not loaded yet; the rest of the variants follow once these are done. */
const sighted = new Set<HTMLElement>();
const loading = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
let observer: IntersectionObserver | null = null;
let restStarted = false;
const visible = new WeakSet<HTMLElement>();
const lastSeen = new WeakMap<HTMLElement, number>();

const isLive = (host: HTMLElement) => host.dataset.loaded === "true";
const variants = () =>
  Array.from(stage.querySelectorAll<HTMLElement>(".variant"));
const moving = () =>
  stage.hasAttribute("data-zooming") || stage.hasAttribute("data-panning");

/** How far the card lies from the middle of the view; 0 when it covers it. */
const distanceFromMiddle = (host: HTMLElement, x: number, y: number) => {
  const box = host.getBoundingClientRect();
  const dx = Math.max(box.left - x, 0, x - box.right);
  const dy = Math.max(box.top - y, 0, y - box.bottom);
  return Math.hypot(dx, dy);
};

const nearestMiddle = (hosts: HTMLElement[]) => {
  const box = wrap.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  let best: HTMLElement | null = null;
  let bestDistance = Infinity;
  hosts.forEach((host) => {
    const distance = distanceFromMiddle(host, x, y);
    if (distance < bestDistance) {
      best = host;
      bestDistance = distance;
    }
  });
  return best as HTMLElement | null;
};

/** The variant numbered first, which always loads, alone, before any other. */
const firstVariant = () => {
  const file = order[0];
  const host = file
    ? stage.querySelector<HTMLElement>(
        '.variant[data-file="' + CSS.escape(file) + '"]',
      )
    : null;
  return host || variants()[0] || null;
};

const release = (host: HTMLElement) => {
  const timer = loading.get(host);
  if (timer) clearTimeout(timer);
  loading.delete(host);
};

const goLive = (host: HTMLElement) => {
  sighted.delete(host);
  lastSeen.set(host, Date.now());
  host.dataset.loaded = "true";
  loading.set(
    host,
    setTimeout(() => {
      release(host);
      pump();
    }, LOAD_LIMIT_MS),
  );
  loadVariant(host);
};

/** The variants out of view load one at a time, and only when nothing seen waits. */
const pump = () => {
  const limit = moving() ? LOADING_MOVING : LOADING_STILL;
  /** The rest wait until the first variant is in, so it never shows last. */
  const first = firstVariant();
  if (first && !isLive(first)) goLive(first);
  if (first && loading.has(first)) return;
  while (loading.size < limit) {
    const seen = Array.from(sighted).filter(
      (host) => host.isConnected && !isLive(host),
    );
    sighted.clear();
    seen.forEach((host) => sighted.add(host));
    let next = nearestMiddle(seen);
    if (!next) {
      if (!restStarted || !allVariantsAlwaysLoaded || loading.size > 0) return;
      next = nearestMiddle(variants().filter((host) => !isLive(host)));
    }
    if (!next) return;
    goLive(next);
  }
};

const onSight = (entries: IntersectionObserverEntry[]) => {
  entries.forEach((entry) => {
    const host = entry.target as HTMLElement;
    if (entry.isIntersecting) {
      visible.add(host);
    } else {
      visible.delete(host);
      lastSeen.set(host, Date.now());
    }
    if (entry.isIntersecting && !isLive(host)) sighted.add(host);
    else sighted.delete(host);
  });
  pump();
};

const busy = (host: HTMLElement) =>
  host.dataset.dragging !== undefined ||
  host.querySelector('[aria-expanded="true"], iframe[data-incoming]') !== null;

/**
 * The frame is swapped for an empty clone rather than emptied in place:
 * dropping `srcdoc` would navigate it and leave an entry in the history.
 */
const unload = (host: HTMLElement) => {
  release(host);
  delete host.dataset.loaded;
  delete host.dataset.ready;
  delete host.dataset.failed;
  const frame = host.querySelector<HTMLIFrameElement>(".variant-crop iframe");
  if (!frame) return;
  const blank = frame.cloneNode(false) as HTMLIFrameElement;
  blank.removeAttribute("srcdoc");
  delete blank.dataset.ready;
  blank.style.minHeight = "";
  frame.replaceWith(blank);
};

/**
 * The first variant is never unloaded: the queue loads it back at once.
 */
const sweep = () => {
  if (!observer || moving()) return;
  const live = variants().filter(isLive);
  const extra = live.length - KEEP_LIVE;
  if (extra <= 0) return;
  const now = Date.now();
  const first = firstVariant();
  live
    .filter(
      (host) =>
        host !== first &&
        !visible.has(host) &&
        !loading.has(host) &&
        !busy(host) &&
        now - (lastSeen.get(host) || 0) >= UNSEEN_MS,
    )
    .sort((a, b) => (lastSeen.get(a) || 0) - (lastSeen.get(b) || 0))
    .slice(0, extra)
    .forEach(unload);
};

const onReady = (event: Event) => {
  release(event.target as HTMLElement);
  pump();
};

/** A variant joins the queue; without an observer it loads at once. */
export const mountVariant = (host: HTMLElement) => {
  if (observer) {
    observer.observe(host);
    return;
  }
  host.dataset.loaded = "true";
  loadVariant(host);
};

export const initLiveFrames = () => {
  stage.addEventListener(VARIANT_READY_EVENT, onReady);
  if (!allVariantsAlwaysLoaded) setInterval(sweep, SWEEP_MS);
  /** More may load at once when the canvas comes to rest. */
  new MutationObserver(pump).observe(stage, {
    attributes: true,
    attributeFilter: ["data-zooming", "data-panning"],
  });
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(onSight, {
      root: wrap,
      rootMargin: VIEW_MARGIN,
    });
  }
  variants().forEach(mountVariant);
  setTimeout(() => {
    restStarted = true;
    pump();
  }, REST_DELAY_MS);
};

import { stage } from "@/scripts/canvas/canvas-dom";
import { swapWhenLoaded } from "@/scripts/canvas/frame-swap";
import { heights, initHeights, rememberHeight } from "@/scripts/canvas/heights";
import { readProjectData } from "@/scripts/canvas/project-data";
import { scheduleLayout } from "@/scripts/canvas/tile-layout";
import { screenHeight, transform } from "@/scripts/canvas/variant-html";
import { restoreWidth, variantWidth } from "@/scripts/canvas/widths";
import { createHeightGuard } from "@/utils/export-canvas-script";

const { slug, page } = readProjectData();

// === iframe height control ===
const inputFixedHeight = document.getElementById(
  "view-fixed-height",
) as HTMLInputElement | null;
const inputViewHeight = document.getElementById(
  "view-height",
) as HTMLInputElement | null;
const viewHeightRow = document.getElementById("view-height-row");
const cropScrollInput = document.getElementById(
  "view-crop-scroll",
) as HTMLInputElement | null;
const cropScrollRow = cropScrollInput
  ? cropScrollInput.closest<HTMLElement>(".tooltip")
  : null;
export const MODE_KEY = "firecanvas.iframeMode." + slug;
export const HEIGHT_KEY = "firecanvas.iframeHeight." + slug;
export const CROP_SCROLL_KEY = "firecanvas.cropScrollbar." + slug;

export const DEFAULT_FIXED_HEIGHT = 2200;

let heightMode = "auto";
export let cropScroll = false;
let fixedHeight = DEFAULT_FIXED_HEIGHT;

/** Everything the height settings hold, set at once by a reset. */
export const setHeightSettings = (
  mode: string,
  height: number,
  scroll: boolean,
) => {
  heightMode = mode;
  fixedHeight = height;
  cropScroll = scroll;
};

/**
 * Each load mounts a brand new frame. Navigating a frame that already
 * holds a document writes an entry into the browser's session history,
 * so the back button would walk through variants instead of leaving
 * the project.
 */
const showVariant = (host: HTMLElement, html: string, failed = false) => {
  const current = host.querySelector<HTMLIFrameElement>(
    ".variant-crop iframe:not([data-incoming])",
  );
  if (!current) return;

  /**
   * Cloned, not built from scratch: a clone keeps the scoped style
   * attribute Astro stamps on template elements, and a fresh element
   * navigates for the first time, which writes no history entry.
   */
  const frame = current.cloneNode(false) as HTMLIFrameElement;
  delete frame.dataset.ready;
  delete frame.dataset.incoming;
  frame.removeAttribute("srcdoc");
  frame.srcdoc = html;
  if (failed) host.dataset.failed = "";
  else delete host.dataset.failed;
  /** A short variant's frame would cut the message and its button off. */
  frame.style.minHeight = failed ? "160px" : "";

  /** A page already on screen stays there until the new one is in (frame-swap.ts). */
  if (current.dataset.ready === "true" && !failed) {
    swapWhenLoaded(
      current,
      frame,
      markReady,
      applyHeightToIframe,
      FRAME_SETTLED_EVENT,
    );
    watchSettle(frame, false);
    return;
  }
  delete host.dataset.ready;
  current.replaceWith(frame);
  attachIframe(frame, failed);
  applyHeightToIframe(frame);
};

/** Only a variant's latest request may fill its frame: a slower, older one is dropped. */
const loadSeqs = new WeakMap<HTMLElement, number>();

/**
 * Only a variant holding a live frame is loaded: the rest are placeholders the
 * load queue mounts later (live-frames.ts), with whatever src is current.
 */
export const loadVariant = (host: HTMLElement, urlOverride?: string) => {
  if (host.dataset.loaded !== "true") return;
  const src = urlOverride || host.dataset.src;
  if (!src) return;
  const seq = (loadSeqs.get(host) || 0) + 1;
  loadSeqs.set(host, seq);
  const vw = parseFloat(host.dataset.vw as string);
  const vh = parseFloat(host.dataset.vh as string);
  let abs;
  try {
    abs = new URL(src, location.href).href;
  } catch (error) {
    console.error(error);
    abs = src;
  }
  const baseHref = abs.replace(/[^/]+(?:\?[^/]*)?$/, "");
  fetch(src, { signal: AbortSignal.timeout(10000) })
    .then((r) => {
      return r.ok ? r.text() : Promise.reject(r.status);
    })
    .then((html) => {
      if (loadSeqs.get(host) !== seq || host.dataset.loaded !== "true") return;
      showVariant(host, transform(html, baseHref, vw, vh, true));
    })
    .catch((reason) => {
      if (loadSeqs.get(host) !== seq || host.dataset.loaded !== "true") return;
      console.error("Could not load " + src, reason);
      showVariant(
        host,
        '<!doctype html><meta charset="utf-8"><body style="margin:0;font:13px/1.5 system-ui;padding:2rem;color:#b00">Could not load ' +
          src +
          " (" +
          (typeof reason === "number"
            ? "status " + reason
            : "no answer from the server") +
          ')<br><button type="button" style="margin-top:.75rem">Retry</button></body>',
        true,
      );
    });
};

/** Only the frames showing an error go again, the rest are left as they are. */
export const retryFailedVariants = () => {
  stage
    .querySelectorAll<HTMLElement>(".variant[data-failed]")
    .forEach((host) => {
      loadVariant(host);
    });
};

/**
 * The label reports the size of the whole page, not of the frame it may
 * be cropped to: a variant that declares a height keeps it, everything
 * else takes the height the document measured for itself. The project keeps
 * the measured one either way: it is the frame's height, which a declared
 * screen of a longer page is not.
 */
export const updateVariantSize = (host: HTMLElement) => {
  const label = host.querySelector(".variant-size");
  if (!label) return;
  const width = variantWidth(host);
  const declared = parseInt(host.dataset.height || "0", 10);
  const frame = host.querySelector("iframe");
  const reported = frame ? parseInt(frame.dataset.contentHeight || "0", 10) : 0;
  const height = declared > 0 ? declared : reported;
  label.textContent =
    (height > 0 ? width + "×" + height : String(width)) + " px";
  if (reported > 0) {
    rememberHeight(host.dataset.file as string, width, reported);
  }
};

/**
 * The frame is sized from last visit's reading before it loads. Left at
 * the guess in the stylesheet it would overflow, and the document's own
 * bar would take width from the content until the real height arrived -
 * which reads as the variant flinching narrower and then wider again.
 * A variant never measured, or changed since, waits at one screen.
 */
export const restoreHeight = (host: HTMLElement) => {
  const height = heights[host.dataset.file as string];
  const frame = host.querySelector("iframe");
  if (!frame) return;
  if (!(height > 0)) {
    frame.style.height =
      screenHeight(parseFloat(host.dataset.vh as string)) + "px";
    return;
  }
  frame.dataset.contentHeight = String(height);
  frame.style.height = height + "px";
  updateVariantSize(host);
};

/**
 * 0 shows the page whole; anything else is the window onto it. Only the
 * fixed height mode crops - a declared height alone never does.
 */
const cropHeight = (host: HTMLElement) => {
  if (heightMode !== "fixed") return 0;
  const declared = parseInt(host.dataset.height || "0", 10);
  return declared > 0 ? declared : fixedHeight;
};

export const applyCrop = (host: HTMLElement) => {
  const crop = host.querySelector<HTMLElement>(".variant-crop");
  if (!crop) return;
  const height = cropHeight(host);
  if (height > 0) {
    crop.dataset.crop = "";
    crop.style.blockSize = height + "px";
    /**
     * The setting decides the bar for every crop, and the bar is only
     * drawn when the page is taller than the crop: `overflow-y: scroll`
     * paints it regardless.
     */
    const frame = crop.querySelector("iframe");
    const content = frame
      ? parseInt(frame.dataset.contentHeight || "0", 10)
      : 0;
    if (cropScroll && content > height) {
      delete crop.dataset.noScroll;
    } else {
      crop.dataset.noScroll = "";
      crop.scrollTop = 0;
    }
  } else {
    delete crop.dataset.crop;
    delete crop.dataset.noScroll;
    crop.style.blockSize = "";
    crop.scrollTop = 0;
  }
};

/**
 * The frame is always as tall as its whole page, in either mode: it is
 * the card around it that crops. A frame cut down to the crop would
 * scroll its own document, and that bar is out of reach.
 */
const applyHeightToIframe = (iframe: HTMLIFrameElement) => {
  /** A taller variant makes its whole row taller, so the rest shifts. */
  scheduleLayout();
  const host = iframe.closest<HTMLElement>(".variant");
  const reported = parseInt(iframe.dataset.contentHeight || "0", 10);
  if (reported > 0) iframe.style.height = reported + "px";
  if (host) {
    applyCrop(host);
    updateVariantSize(host);
  }
};

export const applyHeightAll = () => {
  document
    .querySelectorAll<HTMLIFrameElement>(".variant iframe")
    .forEach(applyHeightToIframe);
};

/** Each frame has its own: a reload mounts a new frame, which starts clean. */
const heightGuards = new WeakMap<HTMLIFrameElement, (height: number) => void>();

const takeReportedHeight = (frame: HTMLIFrameElement, height: number) => {
  let report = heightGuards.get(frame);
  if (!report) {
    const host = frame.closest<HTMLElement>(".variant");
    report = createHeightGuard(
      (next) => {
        frame.dataset.contentHeight = String(next);
        applyHeightToIframe(frame);
      },
      screenHeight(host ? parseFloat(host.dataset.vh as string) : 0),
    );
    heightGuards.set(frame, report);
  }
  report(height);
};

export const VARIANT_READY_EVENT = "firecanvas:variant-ready";
/** Dispatched on a frame once its page has loaded and its height may be taken. */
const FRAME_SETTLED_EVENT = "firecanvas:frame-settled";
/** A page that never says it has loaded is shown anyway after this long. */
const SETTLE_LIMIT_MS = 2500;

const markReady = (iframe: HTMLIFrameElement) => {
  if (iframe.dataset.ready === "true" || !iframe.isConnected) return;
  iframe.dataset.ready = "true";
  const host = iframe.closest<HTMLElement>(".variant");
  if (!host) return;
  host.dataset.ready = "true";
  host.dispatchEvent(new CustomEvent(VARIANT_READY_EVENT, { bubbles: true }));
};

/**
 * Until its page has loaded, a frame keeps the height it was drawn at and only
 * notes what the page reports: images still on the way make a page look
 * shorter for a moment, and following that would shrink the frame and grow it
 * back. The height the page has on `load` is taken as the page is shown.
 */
const settledFrames = new WeakSet<HTMLIFrameElement>();
const pendingHeights = new WeakMap<HTMLIFrameElement, number>();

const settleFrame = (frame: HTMLIFrameElement) => {
  if (settledFrames.has(frame)) return;
  settledFrames.add(frame);
  const height = pendingHeights.get(frame);
  pendingHeights.delete(frame);
  if (height !== undefined) takeReportedHeight(frame, height);
  else applyHeightToIframe(frame);
  frame.dispatchEvent(new Event(FRAME_SETTLED_EVENT));
  /** A frame loading over another is shown by its swap (frame-swap.ts). */
  if (frame.dataset.incoming === undefined) markReady(frame);
};

/** A frame that never says it has settled must not stay hidden. */
const watchSettle = (frame: HTMLIFrameElement, onLoad: boolean) => {
  if (onLoad) frame.addEventListener("load", () => settleFrame(frame));
  setTimeout(() => settleFrame(frame), SETTLE_LIMIT_MS);
};

/** An error page carries no reporter, so it is shown as soon as it loads. */
const attachIframe = (iframe: HTMLIFrameElement, failed = false) => {
  watchSettle(iframe, failed);
};

export const updateHeightUI = () => {
  if (inputFixedHeight) inputFixedHeight.checked = heightMode === "fixed";
  if (inputViewHeight) inputViewHeight.value = String(fixedHeight);
  if (viewHeightRow) viewHeightRow.hidden = heightMode !== "fixed";
  if (cropScrollRow) cropScrollRow.hidden = heightMode !== "fixed";
};

export const variantUrl = (file: string) => {
  return (
    "/variant/" +
    encodeURIComponent(slug) +
    "/" +
    (page ? encodeURIComponent(page) + "/" : "") +
    encodeURIComponent(file)
  );
};

const RETRY_PRESS_SLOP = 5;

const readSetting = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.error(error);
    return null;
  }
};

const saveSetting = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.error(error);
  }
};

export const initFrames = () => {
  /** Measured once: a cropped card widens by however wide the bar is. */
  (() => {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:absolute;top:-9999px;width:100px;height:100px;overflow-y:scroll";
    document.body.appendChild(probe);
    stage.style.setProperty(
      "--scrollbar-w",
      probe.offsetWidth - probe.clientWidth + "px",
    );
    probe.remove();
  })();

  heightMode = readSetting(MODE_KEY) || "auto";
  cropScroll = readSetting(CROP_SCROLL_KEY) === "true";
  fixedHeight = parseInt(
    readSetting(HEIGHT_KEY) || String(DEFAULT_FIXED_HEIGHT),
    10,
  );
  if (!Number.isFinite(fixedHeight) || fixedHeight < 200) {
    fixedHeight = DEFAULT_FIXED_HEIGHT;
  }

  initHeights();

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.__fc !== 1 || typeof data.h !== "number") return;
    const frames = stage.querySelectorAll<HTMLIFrameElement>(".variant iframe");
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      if (frame.contentWindow !== event.source) continue;
      if (settledFrames.has(frame)) {
        takeReportedHeight(frame, data.h);
        return;
      }
      pendingHeights.set(frame, data.h);
      if (data.s === 1) settleFrame(frame);
      return;
    }
  });

  /**
   * The frame takes no pointer on the canvas, so the Retry it shows is pressed
   * from out here. A press passes through the tile and the canvas captures it,
   * so the tile is found by position and a press that stayed put is the click.
   */
  let retryPress: { host: HTMLElement; x: number; y: number } | null = null;
  stage.addEventListener("pointerdown", (event) => {
    const { clientX: x, clientY: y } = event;
    const hosts = stage.querySelectorAll<HTMLElement>(".variant[data-failed]");
    const host = Array.from(hosts).find((node) => {
      const crop = node.querySelector(".variant-crop");
      const box = crop ? crop.getBoundingClientRect() : null;
      return (
        box &&
        x >= box.left &&
        x <= box.right &&
        y >= box.top &&
        y <= box.bottom
      );
    });
    retryPress = host ? { host, x, y } : null;
  });
  window.addEventListener("pointerup", (event) => {
    if (!retryPress) return;
    const { host, x, y } = retryPress;
    retryPress = null;
    if (Math.hypot(event.clientX - x, event.clientY - y) <= RETRY_PRESS_SLOP) {
      loadVariant(host);
    }
  });

  if (inputFixedHeight) {
    inputFixedHeight.addEventListener("change", () => {
      heightMode = inputFixedHeight.checked ? "fixed" : "auto";
      saveSetting(MODE_KEY, heightMode);
      updateHeightUI();
      applyHeightAll();
    });
  }
  if (inputViewHeight) {
    inputViewHeight.addEventListener("input", () => {
      const raw = inputViewHeight.value.trim();
      const v = /^\d+$/.test(raw) ? parseInt(raw, 10) : NaN;
      if (Number.isFinite(v) && v >= 200) {
        fixedHeight = v;
        saveSetting(HEIGHT_KEY, String(v));
        if (heightMode === "fixed") applyHeightAll();
      }
    });
    /** A value too small or not a number goes back to the one in use. */
    inputViewHeight.addEventListener("change", () => {
      inputViewHeight.value = String(fixedHeight);
    });
  }

  updateHeightUI();
  stage.querySelectorAll<HTMLElement>(".variant").forEach(applyCrop);
  stage.querySelectorAll<HTMLElement>(".variant").forEach(restoreWidth);
  stage.querySelectorAll<HTMLElement>(".variant").forEach(restoreHeight);
};

/** The scrollbar setting, wired where the menu's other rows are. */
export const initCropScroll = (inputCropScroll: HTMLInputElement | null) => {
  if (inputCropScroll) {
    inputCropScroll.addEventListener("change", () => {
      cropScroll = inputCropScroll.checked;
      try {
        localStorage.setItem(CROP_SCROLL_KEY, String(cropScroll));
      } catch (error) {
        console.error(error);
      }
      applyHeightAll();
    });
  }
};

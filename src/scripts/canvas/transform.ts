import { stage, wrap } from "@/scripts/canvas/canvas-dom";
import { closeVariantMenu, trackMenu } from "@/scripts/canvas/menus";
import { readProjectData } from "@/scripts/canvas/project-data";
import { closeViewer, viewer } from "@/scripts/canvas/viewer";

const { initialView } = readProjectData();

const zoomDisplay = document.getElementById("zoom-display");
const btnIn = document.getElementById("zoom-in");
const btnOut = document.getElementById("zoom-out");

/** Pan and zoom are not carried between visits: a project always opens
 *  at the same place, however it was left. */
const INITIAL_SCALE = initialView.scale;
const INITIAL_TX = initialView.x;
const INITIAL_TY = initialView.y;
export let scale = INITIAL_SCALE;
let tx = INITIAL_TX;
let ty = INITIAL_TY;
const MIN_SCALE = 0.05;
const MAX_SCALE = 4;

/** Up to this many variants, a page opens centred with its first row large. */
const FEW_VARIANTS = 4;
const FEW_ROW_SHARE = 0.7;
const FEW_TOP = 60;
/** A lone variant would fill the screen at the share the rest get. */
const LONE_SHRINK = 0.7;
/**
 * More variants open at the fixed start, unless their first row would leave
 * the screen half empty there - a row of phones - and then it is enlarged to
 * this share of the screen, up to MANY_MAX_SCALE, and centred.
 */
const MANY_ROW_SHARE = 0.9;
const MANY_MAX_SCALE = 0.5;

/** A phone opens every page at one small zoom, its first variant in the corner. */
const PHONE_QUERY = "(max-width: 29.999rem)";
const PHONE_SCALE = 0.1;
const PHONE_INSET = 32;

/** Moves the view without drawing it; the caller applies it. */
export const setTransform = (
  nextScale: number,
  nextTx: number,
  nextTy: number,
) => {
  scale = nextScale;
  tx = nextTx;
  ty = nextTy;
};

/**
 * Where a page opens, and where Reset all settings returns. A few variants
 * open centred, their first row across 70% of the screen and never above
 * full size, 60 px from the top; more open at the fixed start, or enlarged
 * and centred when their first row is narrow.
 */
export const startView = (row: {
  count: number;
  width: number;
  pad: number;
}) => {
  const screen = wrap.clientWidth;
  if (window.matchMedia(PHONE_QUERY).matches) {
    const offset = PHONE_INSET - row.pad * PHONE_SCALE;
    setTransform(PHONE_SCALE, offset, offset);
    return;
  }
  if (!(row.width > 0) || !(screen > 0)) {
    setTransform(INITIAL_SCALE, INITIAL_TX, INITIAL_TY);
    return;
  }
  if (row.count > FEW_VARIANTS) {
    const enlarged = Math.min(
      MANY_MAX_SCALE,
      (screen * MANY_ROW_SHARE) / row.width,
    );
    if (enlarged <= INITIAL_SCALE) {
      setTransform(INITIAL_SCALE, INITIAL_TX, INITIAL_TY);
      return;
    }
    /** The first row starts as high up as it does at the fixed start. */
    setTransform(
      enlarged,
      (screen - row.width * enlarged) / 2 - row.pad * enlarged,
      INITIAL_TY + row.pad * (INITIAL_SCALE - enlarged),
    );
    return;
  }
  const fitted = Math.max(
    MIN_SCALE,
    Math.min(1, (screen * FEW_ROW_SHARE) / row.width) *
      (row.count === 1 ? LONE_SHRINK : 1),
  );
  setTransform(
    fitted,
    (screen - row.width * fitted) / 2 - row.pad * fitted,
    FEW_TOP - row.pad * fitted,
  );
};

/**
 * The opening view needs the tiles' first row, which this module cannot import
 * without a cycle, so the page hands over how to fit it. Until then Space falls
 * back to the fixed start.
 */
let fitOpeningView = () => setTransform(INITIAL_SCALE, INITIAL_TX, INITIAL_TY);

export const setOpeningView = (fit: () => void) => {
  fitOpeningView = fit;
};

/**
 * Marks the stage while the zoom changes, so fewer variants load at a time until
 * it settles (live-frames.ts). The scale variable follows only once it settles:
 * every element sized against it is restyled when it changes, and doing that
 * on each wheel step was a large share of the work of a zoom.
 */
const ZOOM_SETTLE_MS = 300;
let appliedScale = scale;
let zoomSettleTimer: ReturnType<typeof setTimeout> | undefined;

const syncScaleVar = () => {
  stage.style.setProperty("--canvas-scale", String(scale));
};

/** Moving a layer by dragging is cheap; it is dropped once the drag settles. */
const PAN_SETTLE_MS = 300;
let panSettleTimer: ReturnType<typeof setTimeout> | undefined;

const startPanLayer = () => {
  clearTimeout(panSettleTimer);
  if (!stage.hasAttribute("data-panning")) {
    stage.setAttribute("data-panning", "");
  }
};

const endPanLayer = () => {
  clearTimeout(panSettleTimer);
  panSettleTimer = setTimeout(() => {
    stage.removeAttribute("data-panning");
  }, PAN_SETTLE_MS);
};

const markZooming = () => {
  /** A layer held through a zoom keeps the bitmap of the old scale. */
  clearTimeout(panSettleTimer);
  stage.removeAttribute("data-panning");
  if (!stage.hasAttribute("data-zooming")) {
    stage.setAttribute("data-zooming", "");
  }
  clearTimeout(zoomSettleTimer);
  zoomSettleTimer = setTimeout(() => {
    stage.removeAttribute("data-zooming");
    syncScaleVar();
  }, ZOOM_SETTLE_MS);
};

export const apply = () => {
  stage.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  if (scale !== appliedScale) {
    appliedScale = scale;
    /**
     * The note pins follow every step: they are few, and restyling only
     * their layers spares the rest of the canvas the wait in markZooming.
     */
    stage.querySelectorAll<HTMLElement>(".note-layer").forEach((layer) => {
      layer.style.setProperty("--note-scale", String(scale));
    });
    markZooming();
  } else if (!stage.hasAttribute("data-zooming")) {
    syncScaleVar();
  }
  if (zoomDisplay) {
    zoomDisplay.textContent = Math.round(scale * 100) + "%";
  }
  /** An open menu is anchored to a button that just moved with it. */
  trackMenu();
};

const setScale = (next: number, originX: number, originY: number) => {
  const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, next));
  const ratio = clamped / scale;
  tx = originX - (originX - tx) * ratio;
  ty = originY - (originY - ty) * ratio;
  scale = clamped;
  apply();
};

/** A notch is pixels in one browser, lines or pages in the next. */
const wheelPixels = (e: WheelEvent) => {
  if (e.deltaMode === 1) return e.deltaY * 16;
  if (e.deltaMode === 2) return e.deltaY * wrap.clientHeight;
  return e.deltaY;
};

/**
 * A notch of a mouse is one full step, however large the browser reports it: 48
 * is three lines in Firefox and 100 a notch in Chromium. Anything smaller, as a
 * trackpad sends, is its share of a step, so a gesture zooms by how far it went.
 */
const WHEEL_STEP = 1.1;
const WHEEL_NOTCH_PX = 48;

export const wheelFactor = (pixels: number) => {
  const notches = Math.max(-1, Math.min(1, pixels / WHEEL_NOTCH_PX));
  return Math.pow(WHEEL_STEP, -notches);
};

/** A press on the bar of a cropped variant is a scroll, not a pan. */
export const onScrollbar = (e: PointerEvent) => {
  const el = e.target as HTMLElement | null;
  if (!el || !el.classList || !el.classList.contains("variant-crop")) {
    return false;
  }
  return e.offsetX > el.clientWidth;
};

/**
 * The wrap must never sit scrolled: every sum here measures from its top-left
 * corner. Its `overflow: clip` rules a scroll out; where `clip` is not
 * supported, a scroll that still lands is handed to the pan instead, so the
 * view stays where it was.
 */
const absorbScroll = () => {
  const { scrollLeft, scrollTop } = wrap;
  if (!scrollLeft && !scrollTop) return;
  wrap.scrollLeft = 0;
  wrap.scrollTop = 0;
  tx -= scrollLeft;
  ty -= scrollTop;
  apply();
};

const FOCUS_MARGIN = 24;

/** How far to move one axis so a box shows in the view, its start first when it cannot fit. */
const revealShift = (
  start: number,
  end: number,
  viewStart: number,
  viewEnd: number,
) => {
  if (end - start > viewEnd - viewStart - FOCUS_MARGIN * 2) {
    const shown = start >= viewStart && start <= viewEnd;
    return shown ? 0 : viewStart + FOCUS_MARGIN - start;
  }
  if (start < viewStart) return viewStart + FOCUS_MARGIN - start;
  if (end > viewEnd) return viewEnd - FOCUS_MARGIN - end;
  return 0;
};

/**
 * With the wrap unscrollable the browser can no longer bring a focused button
 * into view, so the canvas pans to it instead, as it would for a keyboard user
 * reaching a variant off the screen. Only a focus the browser would show: a
 * click already lands on something in view, and some browsers focus a
 * scrollable crop on a click.
 */
const revealFocus = (e: FocusEvent) => {
  const target = e.target as Element | null;
  if (!target || !target.getBoundingClientRect) return;
  try {
    if (!target.matches(":focus-visible")) return;
  } catch (error) {
    console.error(error);
    return;
  }
  const box = target.getBoundingClientRect();
  if (!box.width && !box.height) return;
  const view = wrap.getBoundingClientRect();
  const dx = revealShift(box.left, box.right, view.left, view.right);
  const dy = revealShift(box.top, box.bottom, view.top, view.bottom);
  if (!dx && !dy) return;
  tx += dx;
  ty += dy;
  apply();
};

const MAX_CTRL_NOTCHES = 4;

/**
 * A precision trackpad sends a pinch as many small steps. An older one sends
 * notches of a wheel, several at once when the fingers move fast; Firefox
 * counts those in lines, three to a notch.
 */
const ctrlZoomFactor = (e: WheelEvent) => {
  if (e.deltaMode === 0 && Math.abs(e.deltaY) < WHEEL_NOTCH_PX) {
    return Math.exp(-e.deltaY / 100);
  }
  const notches = e.deltaY / (e.deltaMode === 0 ? 100 : 3);
  return Math.pow(
    WHEEL_STEP,
    -Math.max(-MAX_CTRL_NOTCHES, Math.min(MAX_CTRL_NOTCHES, notches)),
  );
};

/**
 * A pinch on a trackpad arrives as Ctrl and the wheel, and some drivers press
 * the real key, so the two cannot be told apart: both zoom the canvas, also
 * from the bars around it. Under an open window they stay with the browser.
 */
const zoomWithCtrl = (e: WheelEvent) => {
  if (!e.ctrlKey || e.metaKey) return;
  if (
    document.querySelector(
      'dialog[open], [data-vaul-drawer][data-state="open"]',
    ) ||
    (viewer && !viewer.hidden)
  )
    return;
  e.preventDefault();
  absorbScroll();
  closeVariantMenu();
  const box = wrap.getBoundingClientRect();
  setScale(
    scale * ctrlZoomFactor(e),
    e.clientX - box.left,
    e.clientY - box.top,
  );
};

export const initTransform = () => {
  window.addEventListener("wheel", zoomWithCtrl, { passive: false });
  wrap.addEventListener("scroll", absorbScroll);
  stage.addEventListener("focusin", revealFocus);

  wrap.addEventListener(
    "wheel",
    (e) => {
      /** Ctrl is handled by `zoomWithCtrl`; with Cmd the browser zooms the page. */
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      absorbScroll();
      closeVariantMenu();
      /**
       * Over a cropped variant the wheel scrolls it instead of zooming;
       * the distance is divided by the zoom so one notch moves the same
       * on screen however far out the canvas sits.
       */
      const crop = e.target
        ? (e.target as Element).closest(
            ".variant-crop[data-crop]:not([data-no-scroll])",
          )
        : null;
      if (crop && crop.scrollHeight > crop.clientHeight) {
        crop.scrollTop += wheelPixels(e) / scale;
        return;
      }
      /**
       * A sideways swipe pans instead of zooming, drift and all. A mouse
       * without a tilt wheel never sends one, so the wheel zooms as before.
       */
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
        const unit =
          e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? wrap.clientWidth : 1;
        tx -= e.deltaX * unit;
        ty -= e.deltaY * unit;
        apply();
        return;
      }
      const rect = wrap.getBoundingClientRect();
      const ox = e.clientX - rect.left;
      const oy = e.clientY - rect.top;
      setScale(scale * wheelFactor(wheelPixels(e)), ox, oy);
    },
    { passive: false },
  );

  /**
   * Safari ignores `touch-action` for a touch that lands on a frame and drags
   * the whole page. A cropped variant keeps its own scroll.
   */
  wrap.addEventListener(
    "touchmove",
    (e) => {
      const crop = (e.target as Element).closest(
        ".variant-crop[data-crop]:not([data-no-scroll])",
      );
      if (crop && crop.scrollHeight > crop.clientHeight) return;
      if (e.cancelable) e.preventDefault();
    },
    { passive: false },
  );

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startTx = 0;
  let startTy = 0;

  /**
   * Touch gets the same canvas as the mouse: one finger pans, two
   * fingers pinch to zoom and drag at once, so the pointers are tracked
   * rather than handled one event at a time.
   */
  const pointers = new Map<number, { x: number; y: number }>();
  let lastPinch: { dist: number; cx: number; cy: number } | null = null;

  const pinchState = () => {
    const points = Array.from(pointers.values());
    const rect = wrap.getBoundingClientRect();
    const dx = points[0].x - points[1].x;
    const dy = points[0].y - points[1].y;
    return {
      dist: Math.hypot(dx, dy) || 1,
      cx: (points[0].x + points[1].x) / 2 - rect.left,
      cy: (points[0].y + points[1].y) / 2 - rect.top,
    };
  };

  const stopDrag = () => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove("dragging");
    endPanLayer();
  };

  wrap.addEventListener("pointerdown", (e) => {
    const target = e.target as Element | null;
    if (target && target.closest("iframe")) return;
    if (onScrollbar(e)) return;
    /**
     * Controls on a variant label have to stay clickable: capturing the
     * pointer here would retarget the following click to the canvas.
     */
    if (target && target.closest("button, a, input, select")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      stopDrag();
      lastPinch = pointers.size === 2 ? pinchState() : null;
      return;
    }

    dragging = true;
    wrap.classList.add("dragging");
    startPanLayer();
    try {
      wrap.setPointerCapture(e.pointerId);
    } catch (error) {
      console.error(error);
    }
    startX = e.clientX;
    startY = e.clientY;
    startTx = tx;
    startTy = ty;
  });

  wrap.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointers.size === 2) {
      const now = pinchState();
      if (lastPinch) {
        setScale(scale * (now.dist / lastPinch.dist), now.cx, now.cy);
        tx += now.cx - lastPinch.cx;
        ty += now.cy - lastPinch.cy;
        apply();
      }
      lastPinch = now;
      return;
    }

    if (!dragging) return;
    tx = startTx + (e.clientX - startX);
    ty = startTy + (e.clientY - startY);
    apply();
  });

  const endDrag = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinch = null;
    if (!dragging) return;
    stopDrag();
    try {
      wrap.releasePointerCapture(e.pointerId);
    } catch {
      /* ignored */
    }
  };
  wrap.addEventListener("pointerup", endDrag);
  wrap.addEventListener("pointercancel", endDrag);
  wrap.addEventListener("pointerleave", endDrag);

  const ZOOM_STEP = 1.25;
  const ZOOM_HOLD_STEP = 1.1;
  const ZOOM_HOLD_DELAY = 400;
  const ZOOM_HOLD_RATE = 70;
  let zoomHoldDelay: ReturnType<typeof setTimeout> | undefined;
  let zoomHoldTimer: ReturnType<typeof setInterval> | undefined;

  const zoomFromCenter = (factor: number) => {
    const rect = wrap.getBoundingClientRect();
    setScale(scale * factor, rect.width / 2, rect.height / 2);
  };

  const stopZoomHold = () => {
    clearTimeout(zoomHoldDelay);
    clearInterval(zoomHoldTimer);
    zoomHoldDelay = undefined;
    zoomHoldTimer = undefined;
  };

  /** One step, a pause that proves it was a hold, then run. */
  const startZoomHold = (direction: number) => {
    stopZoomHold();
    zoomFromCenter(Math.pow(ZOOM_STEP, direction));
    zoomHoldDelay = setTimeout(() => {
      zoomHoldTimer = setInterval(() => {
        zoomFromCenter(Math.pow(ZOOM_HOLD_STEP, direction));
      }, ZOOM_HOLD_RATE);
    }, ZOOM_HOLD_DELAY);
  };

  const bindZoomButton = (button: HTMLElement | null, direction: number) => {
    if (!button) return;
    button.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      startZoomHold(direction);
    });
    /**
     * A pointer press already stepped on pointerdown, so only clicks with
     * no pointer behind them (keyboard, the + and - shortcuts) step here.
     */
    button.addEventListener("click", (e) => {
      if (e.detail > 0) return;
      zoomFromCenter(Math.pow(ZOOM_STEP, direction));
    });
  };

  bindZoomButton(btnIn, 1);
  bindZoomButton(btnOut, -1);

  /** Released anywhere, or the window taken away: the run is over. */
  window.addEventListener("pointerup", stopZoomHold);
  window.addEventListener("pointercancel", stopZoomHold);
  window.addEventListener("blur", stopZoomHold);

  const PAN_STEP = 160;
  const PAN_STEP_FAST = 3;
  /** An arrow moves the view, so the stage travels the opposite way. */
  const PAN_KEYS = new Map([
    ["ArrowLeft", [1, 0]],
    ["ArrowRight", [-1, 0]],
    ["ArrowUp", [0, 1]],
    ["ArrowDown", [0, -1]],
  ]);

  const KEY_OVERLAYS =
    'dialog[open], [data-vaul-drawer][data-state="open"], [popover="auto"]:popover-open:not(#note-popover)';
  const KEY_PRESSABLE = 'button, summary, [role="button"], [role="switch"]';
  const ALT_ZOOM_KEYS = ["+", "=", "-", "_"];

  /**
   * The canvas keys stand down while anything else owns the keyboard:
   * an open dialog, the settings drawer, an open menu, the viewer, or a
   * text field.
   * Space also leaves a focused button alone, since it would press it
   * at the same time.
   */
  const canvasKeysBlocked = (e: KeyboardEvent) => {
    if (document.querySelector(KEY_OVERLAYS)) return true;
    if (viewer && !viewer.hidden) return true;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (!target) return false;
    if (target.isContentEditable) return true;
    return e.key === " " && target.closest(KEY_PRESSABLE) !== null;
  };

  document.addEventListener("keydown", (e) => {
    if (
      e.target &&
      ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as Element).tagName)
    )
      return;
    if (e.key === "Escape") {
      closeViewer();
    }
    if (e.ctrlKey || e.metaKey || canvasKeysBlocked(e)) return;
    if (e.altKey && !ALT_ZOOM_KEYS.includes(e.key)) return;
    if (e.key === "0") {
      scale = 1;
      tx = 0;
      ty = 0;
      apply();
    }
    /** Space returns to where the page opened, fitted to its variants. */
    if (e.key === " ") {
      e.preventDefault();
      fitOpeningView();
      apply();
    }
    if (e.key === "+" || e.key === "=") {
      if (btnIn) btnIn.click();
    }
    if (e.key === "-" || e.key === "_") {
      if (btnOut) btnOut.click();
    }

    const pan = PAN_KEYS.get(e.key);
    if (pan) {
      e.preventDefault();
      const step = e.shiftKey ? PAN_STEP * PAN_STEP_FAST : PAN_STEP;
      tx += pan[0] * step;
      ty += pan[1] * step;
      apply();
    }
  });
};

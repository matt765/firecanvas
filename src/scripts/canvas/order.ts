import { stage } from "@/scripts/canvas/canvas-dom";
import { readProjectData } from "@/scripts/canvas/project-data";
import {
  nodeFor,
  saveView,
  scheduleLayout,
  startLayout,
  view,
} from "@/scripts/canvas/tile-layout";
import { scale } from "@/scripts/canvas/transform";
import { apiFetch } from "@/scripts/common/api";

const { slug, page } = readProjectData();

interface Drag {
  host: HTMLElement;
  selector: string;
  node: HTMLElement;
  file: string;
  x: number;
  y: number;
  active: boolean;
  last: string | null;
}

interface Placing {
  node: HTMLElement;
  file: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
}

// === order ===

export let order: string[] = [];

/** The single view has no tiles, so it draws the order on its own tabs. */
let orderListener: (() => void) | null = null;

export const setOrderListener = (listener: () => void) => {
  orderListener = listener;
};

export const applyOrder = (files: string[]) => {
  order = files.slice();
  order.forEach((file, i) => {
    const node = stage ? nodeFor(file) : null;
    if (!node) return;
    const num = node.querySelector(".variant-num");
    if (num) num.textContent = String(i + 1).padStart(2, "0");
    node
      .querySelectorAll<HTMLButtonElement>(".variant-move")
      .forEach((button) => {
        const step = Number(button.dataset.move);
        const target = i + step;
        button.disabled = target < 0 || target >= order.length;
      });
  });
  scheduleLayout();
  if (orderListener) orderListener();
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving = 0;

/** True while this page holds an arrangement the server has not got. */
export const unsaved = () => {
  return drag !== null || saveTimer !== null || saving > 0;
};

/** The order the server is known to hold, put back when a save is refused. */
let savedOrder: string[] = [];

export const setSavedOrder = (files: string[]) => {
  savedOrder = files;
};

export const saveOrder = () => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    saving++;
    const sent = order.slice();
    let reason = "";
    try {
      const response = await apiFetch(
        "/api/projects/" + encodeURIComponent(slug) + "/order",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order: sent, page: page }),
        },
      );
      if (!response.ok) {
        if (response.status !== 500) {
          reason = await response.text().catch((error: unknown) => {
            console.error(error);
            return "";
          });
        }
        throw new Error("Request failed (" + response.status + ")");
      }
      savedOrder = sent;
    } catch (error) {
      console.error("Could not save the order", error);
      if (window.fcToast)
        window.fcToast(reason || "The new order was not saved", "error");
      /** Only when nothing newer is on its way, which would carry its own order. */
      if (saving === 1 && saveTimer === null && drag === null) {
        const kept = new Set(order);
        const back = savedOrder.filter((file) => {
          return kept.has(file);
        });
        order.forEach((file) => {
          if (back.indexOf(file) === -1) back.push(file);
        });
        applyOrder(back);
      }
    } finally {
      saving--;
    }
  }, 250);
};

/**
 * Keeps this page's own arrangement while a save is still on its way,
 * and takes only what the folder gained or lost from the update that
 * crossed it.
 */
export const mergeOrder = (files: string[]) => {
  const exists = new Set(files);
  const merged = order.filter((file) => {
    return exists.has(file);
  });
  const known = new Set(merged);
  files.forEach((file) => {
    if (!known.has(file)) merged.push(file);
  });
  return merged;
};

/**
 * Lands the dragged tile on one side of the tile under the pointer:
 * after it when dragging forward, before it when dragging back.
 *
 * A tile wider than the one it displaces can stay under the pointer
 * after the swap, so the caller ignores the same target until the
 * pointer leaves it - otherwise the two would trade places endlessly.
 */
const moveBeside = (file: string, target: string, after: boolean) => {
  const rest = order.filter((f) => {
    return f !== file;
  });
  const at = rest.indexOf(target);
  if (at === -1) return false;

  const next = rest.slice();
  next.splice(after ? at + 1 : at, 0, file);
  if (
    next.every((f, i) => {
      return f === order[i];
    })
  )
    return false;

  applyOrder(next);
  return true;
};

export const moveTo = (file: string, index: number) => {
  const from = order.indexOf(file);
  if (from === -1 || index < 0 || index >= order.length || index === from) {
    return false;
  }
  const next = order.slice();
  next.splice(index, 0, next.splice(from, 1)[0]);
  applyOrder(next);
  return true;
};

export const initOrder = () => {
  order = Array.prototype.map.call(
    stage.querySelectorAll(".variant"),
    (node) => {
      return node.dataset.file;
    },
  ) as string[];
};

export const startOrder = () => {
  savedOrder = order.slice();
  applyOrder(order);
  startLayout();
};

export const initMoveButtons = () => {
  /** Two frames: long enough for the jump and the hover it invalidates. */
  const freezeShift = () => {
    stage.dataset.shifting = "true";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        delete stage.dataset.shifting;
      });
    });
  };

  stage.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      ".variant-move",
    );
    if (!button) return;
    event.stopPropagation();
    freezeShift();
    const host = button.closest<HTMLElement>(".variant");
    if (!host) return;
    const from = order.indexOf(host.dataset.file as string);
    if (
      moveTo(host.dataset.file as string, from + Number(button.dataset.move))
    ) {
      saveOrder();
    }
  });
};

// === reorder by dragging the label ===

let drag: Drag | null = null;

/** The tile or tab the pointer is over, ignoring the one being dragged. */
const dropTarget = (x: number, y: number) => {
  const { host, selector, node: dragged } = drag as Drag;
  const nodes = host.querySelectorAll<HTMLElement>(selector);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node === dragged) continue;
    const box = node.getBoundingClientRect();
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
      return node;
    }
  }
  return null;
};

const DRAG_THRESHOLD = 5;
const GHOST_WIDTH = 200;
const GHOST_MAX_HEIGHT = 280;
const GHOST_OFFSET = 14;

let ghost: HTMLElement | null = null;

/**
 * Astro scopes its styles to an attribute, which an element built from
 * scratch does not carry - without it the element would render unstyled.
 */
export const scopeLike = (source: Element, target: Element) => {
  Array.prototype.forEach.call(source.attributes, (attr) => {
    if (attr.name.indexOf("data-astro-cid-") === 0) {
      target.setAttribute(attr.name, attr.value);
    }
  });
};

/** Keeps the tile's proportions, at a size that stays readable zoomed out. */
const showGhost = (node: HTMLElement) => {
  const box = node.getBoundingClientRect();
  const ratio = box.width > 0 ? box.height / box.width : 1.4;

  ghost = document.createElement("div");
  ghost.className = "drag-ghost";
  /**
   * Placement is set here rather than in the stylesheet: the ghost only
   * ever floats over the page, so it must not be able to take part in
   * the layout even if the styles do not reach it.
   */
  ghost.style.position = "fixed";
  ghost.style.top = "0";
  ghost.style.left = "0";
  ghost.style.zIndex = "40";
  ghost.style.pointerEvents = "none";
  ghost.style.width = GHOST_WIDTH + "px";
  /** A tab has no body to stand for, so its ghost is the label alone. */
  if (node.matches(".single-tab")) {
    ghost.dataset.labelOnly = "true";
  } else {
    ghost.style.height = Math.min(GHOST_WIDTH * ratio, GHOST_MAX_HEIGHT) + "px";
  }

  const bar = document.createElement("span");
  const num = node.querySelector(".variant-num, .tab-num");
  bar.textContent =
    (num ? num.textContent + " · " : "") +
    (node.dataset.file as string).replace(/\.html$/i, "");
  ghost.appendChild(bar);
  document.body.appendChild(ghost);
};

const moveGhost = (x: number, y: number) => {
  if (!ghost) return;
  ghost.style.transform =
    "translate(" + (x + GHOST_OFFSET) + "px," + (y + GHOST_OFFSET) + "px)";
};

const hideGhost = () => {
  if (!ghost) return;
  ghost.remove();
  ghost = null;
};

/** Arms a reorder of `host`'s items; nothing shows until the pointer travels. */
export const armDragOrder = (
  host: HTMLElement,
  selector: string,
  node: HTMLElement,
  x: number,
  y: number,
) => {
  drag = {
    host: host,
    selector: selector,
    node: node,
    file: node.dataset.file as string,
    x: x,
    y: y,
    active: false,
    last: null,
  };
};

/** Follows the pointer and reports whether a reorder is under way. */
export const followDragOrder = (x: number, y: number) => {
  if (!drag) return false;

  if (!drag.active) {
    const moved = Math.abs(x - drag.x) + Math.abs(y - drag.y);
    if (moved < DRAG_THRESHOLD) return false;
    drag.active = true;
    drag.node.dataset.dragging = "true";
    drag.host.dataset.reordering = "true";
    showGhost(drag.node);
  }

  moveGhost(x, y);
  const over = dropTarget(x, y);
  if (!over) {
    drag.last = null;
    return true;
  }
  if (over.dataset.file === drag.last) return true;
  drag.last = over.dataset.file as string;
  moveBeside(
    drag.file,
    over.dataset.file as string,
    order.indexOf(over.dataset.file as string) > order.indexOf(drag.file),
  );
  return true;
};

/** Ends a reorder, saves what it changed and reports whether one ran. */
export const endDragOrder = () => {
  if (!drag) return false;
  const moved = drag.active;
  delete drag.node.dataset.dragging;
  delete drag.host.dataset.reordering;
  hideGhost();
  drag = null;
  if (moved) saveOrder();
  return moved;
};

/** Moving a tile by hand; null unless free placement is on. */
let place: Placing | null = null;

export const initDragReorder = () => {
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    const label = target.closest<HTMLElement>(".variant-label");
    if (!label || target.closest("button, a")) return;
    const node = label.closest<HTMLElement>(".variant");
    if (!node) return;

    /** Held here so the canvas underneath does not start panning too. */
    event.stopPropagation();

    if (view.free) {
      const at = view.places[node.dataset.file as string] || { x: 0, y: 0 };
      place = {
        node: node,
        file: node.dataset.file as string,
        x: event.clientX,
        y: event.clientY,
        ox: at.x,
        oy: at.y,
      };
      node.dataset.dragging = "true";
      stage.dataset.placing = "true";
      try {
        label.setPointerCapture(event.pointerId);
      } catch (error) {
        console.error(error);
      }
      return;
    }

    if (order.length < 2) return;
    armDragOrder(stage, ".variant", node, event.clientX, event.clientY);
    try {
      label.setPointerCapture(event.pointerId);
    } catch (error) {
      console.error(error);
    }
  });

  stage.addEventListener("pointermove", (event) => {
    if (place) {
      /** The pointer travels in screen pixels; the canvas is scaled. */
      const k = scale || 1;
      view.places[place.file] = {
        x: place.ox + (event.clientX - place.x) / k,
        y: place.oy + (event.clientY - place.y) / k,
      };
      scheduleLayout();
      return;
    }
    followDragOrder(event.clientX, event.clientY);
  });

  const endPointer = () => {
    if (place) {
      delete place.node.dataset.dragging;
      delete stage.dataset.placing;
      place = null;
      saveView();
      return;
    }
    endDragOrder();
  };

  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
};

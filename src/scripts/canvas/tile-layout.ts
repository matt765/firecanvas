import { stage } from "@/scripts/canvas/canvas-dom";
import { trackMenu } from "@/scripts/canvas/menus";
import { order } from "@/scripts/canvas/order";
import { readProjectData } from "@/scripts/canvas/project-data";
import { PAGE_KEY_SUFFIX } from "@/scripts/canvas/project-keys";
import { settingsDefaults } from "@/utils/settings-defaults";

const { slug } = readProjectData();

interface Place {
  x: number;
  y: number;
}

export interface CanvasView {
  perRow: number;
  oneRow: boolean;
  free: boolean;
  places: Record<string, Place>;
}

export const nodeFor = (file: string) => {
  return stage.querySelector<HTMLElement>(
    '.variant[data-file="' + CSS.escape(file) + '"]',
  );
};

// === layout ===

const LAYOUT_KEY = "firecanvas.layout." + slug + PAGE_KEY_SUFFIX;
export const MAX_PER_ROW = 40;
/** A project nobody arranged yet starts from the default picked in settings. */
export const readDefaultPerRow = () => {
  try {
    const n = Math.trunc(
      Number(localStorage.getItem("firecanvas.defaultPerRow")),
    );
    return n >= 1 && n <= MAX_PER_ROW ? n : settingsDefaults().variantsPerRow;
  } catch (error) {
    console.error(error);
    return settingsDefaults().variantsPerRow;
  }
};

export let DEFAULT_PER_ROW = settingsDefaults().variantsPerRow;

export const setDefaultPerRow = (next: number) => {
  DEFAULT_PER_ROW = next;
};

/**
 * The settings of this menu are shared by every page of the project;
 * only the places free placement remembers stay per page, under the
 * page's own layout key, because each page holds different files.
 */
export const VIEW_KEY = "firecanvas.view." + slug;
export const ROOT_LAYOUT_KEY = "firecanvas.layout." + slug;

export const readStored = (key: string) => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return raw && typeof raw === "object" ? raw : null;
  } catch (error) {
    console.error(error);
    return null;
  }
};

export let view: CanvasView;

const clampPerRow = (value: unknown) => {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_PER_ROW;
  return Math.min(n, MAX_PER_ROW);
};

/** Stored only once picked here, so a project left alone keeps following the default. */
let ownPerRow = false;

export const setOwnPerRow = (own: boolean) => {
  ownPerRow = own;
};

export const saveView = () => {
  try {
    const shared: { oneRow: boolean; free: boolean; perRow?: number } = {
      oneRow: view.oneRow,
      free: view.free,
    };
    if (ownPerRow) shared.perRow = view.perRow;
    localStorage.setItem(VIEW_KEY, JSON.stringify(shared));
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ places: view.places }));
  } catch (error) {
    console.error(error);
  }
};

export const spacing = () => {
  const style = getComputedStyle(stage);
  return {
    gap: parseFloat(style.getPropertyValue("--canvas-gap")) || 0,
    pad: parseFloat(style.getPropertyValue("--canvas-pad")) || 0,
  };
};

let layoutReady = false;
let layoutPending = false;

/**
 * Heights arrive one variant at a time as the frames report themselves,
 * so the pass is folded into the next frame rather than run per report.
 */
let laidOut = false;

export const scheduleLayout = () => {
  if (!layoutReady || layoutPending) return;
  /**
   * The first arrangement runs now rather than next frame. Tiles are
   * placed by this function, so waiting a frame lets the browser paint
   * them all stacked in the corner first - the canvas then appears to
   * open on one variant and scatter into the rest a moment later.
   */
  if (!laidOut) {
    laidOut = true;
    layout();
    return;
  }
  layoutPending = true;
  requestAnimationFrame(() => {
    layoutPending = false;
    layout();
  });
};

/**
 * Every box is measured before a single tile is moved: reading a box
 * after a write makes the browser lay the page out again, and mixing
 * the two would do that once per variant.
 */
const layout = () => {
  const nodes = order.map(nodeFor).filter(Boolean) as HTMLElement[];
  if (!nodes.length) return;

  const space = spacing();
  const boxes = nodes.map((node) => {
    return { w: node.offsetWidth, h: node.offsetHeight };
  });

  const places: (Place | null)[] = [];
  let right = 0;
  let bottom = 0;

  /** The grid; in free placement also the tiles that have no place yet. */
  const placeInRows = (indices: number[], top: number) => {
    const perRow = view.oneRow
      ? indices.length
      : Math.min(view.perRow, indices.length);
    let x = 0;
    let y = top;
    let rowHeight = 0;
    indices.forEach((i, n) => {
      if (n > 0 && n % perRow === 0) {
        y += rowHeight + space.gap;
        x = 0;
        rowHeight = 0;
      }
      places[i] = { x: x, y: y };
      x += boxes[i].w + space.gap;
      right = Math.max(right, x - space.gap);
      rowHeight = Math.max(rowHeight, boxes[i].h);
      bottom = Math.max(bottom, y + rowHeight);
    });
  };

  if (view.free) {
    /**
     * Arranged tiles first, so a variant the folder gained while this
     * was on can be dropped below them rather than on top of one.
     */
    const waiting: number[] = [];
    nodes.forEach((item, i) => {
      const at = view.places[item.dataset.file as string];
      places.push(at || null);
      if (!at) {
        waiting.push(i);
        return;
      }
      right = Math.max(right, at.x + boxes[i].w);
      bottom = Math.max(bottom, at.y + boxes[i].h);
    });

    if (waiting.length) {
      placeInRows(
        waiting,
        waiting.length < nodes.length ? bottom + space.gap : 0,
      );
      waiting.forEach((i) => {
        view.places[nodes[i].dataset.file as string] = places[i] as Place;
      });
    }
  } else {
    placeInRows(
      nodes.map((_, i) => {
        return i;
      }),
      0,
    );
  }

  nodes.forEach((node, i) => {
    node.style.left = space.pad + (places[i] as Place).x + "px";
    node.style.top = space.pad + (places[i] as Place).y + "px";
  });
  stage.style.inlineSize = right + space.pad * 2 + "px";
  stage.style.blockSize = bottom + space.pad * 2 + "px";
  trackMenu();
};

/**
 * What the view a page opens at is fitted to: how many variants it has, and
 * how wide its first row is. Free placement has no rows, so the whole
 * arrangement counts.
 */
export const firstRow = () => {
  const nodes = order.map(nodeFor).filter(Boolean) as HTMLElement[];
  const space = spacing();
  const arranged = parseFloat(stage.style.inlineSize) - space.pad * 2;
  if (view.free && arranged > 0) {
    return { count: nodes.length, width: arranged, pad: space.pad };
  }
  const inRow = view.oneRow
    ? nodes.length
    : Math.min(view.perRow, nodes.length);
  const width = nodes
    .slice(0, inRow)
    .reduce(
      (sum, node, i) => sum + node.offsetWidth + (i > 0 ? space.gap : 0),
      0,
    );
  return { count: nodes.length, width, pad: space.pad };
};

/**
 * Tiles keep the spot the rows gave them, so turning free placement on
 * moves nothing. An arrangement made earlier is left alone.
 */
export const seedPlaces = () => {
  const space = spacing();
  order.forEach((file) => {
    if (view.places[file]) return;
    const node = nodeFor(file);
    if (!node) return;
    view.places[file] = {
      x: (parseFloat(node.style.left) || 0) - space.pad,
      y: (parseFloat(node.style.top) || 0) - space.pad,
    };
  });
};

export const initTileLayout = () => {
  DEFAULT_PER_ROW = readDefaultPerRow();

  const storedPlaces = (readStored(LAYOUT_KEY) || {}).places;
  /** Settings saved before they were shared come from this page, else the root one. */
  const sharedView = readStored(VIEW_KEY);
  const legacyView = sharedView
    ? null
    : readStored(LAYOUT_KEY) || readStored(ROOT_LAYOUT_KEY);
  const storedView = sharedView || legacyView || {};
  view = {
    perRow: clampPerRow(storedView.perRow),
    oneRow: storedView.oneRow === true,
    free: storedView.free === true,
    places:
      storedPlaces && typeof storedPlaces === "object" ? storedPlaces : {},
  };

  ownPerRow = Math.trunc(Number(storedView.perRow)) >= 1;

  if (legacyView) saveView();
};

/** The first pass runs at once, outside the schedule. */
export const startLayout = () => {
  layoutReady = true;
  try {
    layout();
  } finally {
    stage.dataset.laidOut = "true";
  }
};

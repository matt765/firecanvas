import { stage } from "@/scripts/canvas/canvas-dom";
import {
  applyCrop,
  loadVariant,
  restoreHeight,
  retryFailedVariants,
  variantUrl,
} from "@/scripts/canvas/frames";
import { mountVariant } from "@/scripts/canvas/live-frames";
import { navigateWhenIdle } from "@/scripts/canvas/note-editor";
import { notesUrl, renderNotes, setNotes } from "@/scripts/canvas/notes";
import {
  applyOrder,
  mergeOrder,
  setSavedOrder,
  unsaved,
} from "@/scripts/canvas/order";
import { applyPagesEnabled } from "@/scripts/canvas/pages";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import type { VariantItem } from "@/scripts/canvas/single-view";
import { scheduleLayout } from "@/scripts/canvas/tile-layout";
import {
  applyVariantWidth,
  restoreWidth,
  variantWidth,
} from "@/scripts/canvas/widths";
import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";
import type { ProjectLayout, ProjectPages } from "@/utils/project-meta";

const { slug, page, pages, layout, isMobile, refHeight } = readProjectData();

/**
 * A page left for good comes back from the back/forward cache with the flag
 * it set on its way out, and every layout follows the stream through it.
 */
window.addEventListener("pageshow", (event) => {
  if (event.persisted) canvasShared.leaving = false;
});

/**
 * Built by cloning a variant already on the canvas: elements made from
 * scratch miss the attribute Astro scopes its styles to, and would be
 * mounted unstyled.
 */
const makeVariant = (item: VariantItem) => {
  const template = stage.querySelector(".variant");
  if (!template) return null;

  const file = item.file;
  const node = template.cloneNode(true) as HTMLElement;
  node.dataset.file = file;
  node.dataset.mobile = String(isMobile);
  node.dataset.width = String(item.width);
  if (item.widthOverride) {
    node.dataset.widthOverride = String(item.widthOverride);
  } else {
    delete node.dataset.widthOverride;
  }
  node.dataset.vh = String((item.height || refHeight) / 100);
  node.dataset.height = item.height ? String(item.height) : "";
  node.dataset.src = variantUrl(file) + "?v=" + Math.trunc(item.mtime);
  delete node.dataset.loaded;
  delete node.dataset.mtime;
  delete node.dataset.ready;
  delete node.dataset.dragging;
  node.querySelectorAll("[aria-expanded]").forEach((button) => {
    button.setAttribute("aria-expanded", "false");
  });

  const name = node.querySelector(".variant-name");
  if (name) name.textContent = file.replace(/\.html$/i, "");

  const frame = node.querySelector("iframe");
  if (frame) {
    frame.title = file;
    frame.removeAttribute("srcdoc");
    frame.removeAttribute("style");
    delete frame.dataset.ready;
    delete frame.dataset.contentHeight;
  }
  restoreWidth(node);
  restoreHeight(node);
  applyCrop(node);
  return node;
};

/** The viewer and the code view show a file on their own, apart from the tile. */
const announceChange = (file: string) => {
  document.dispatchEvent(
    new CustomEvent("firecanvas:variant-changed", { detail: { file } }),
  );
};

const syncVariants = (list: VariantItem[]) => {
  /** The empty view is drawn on the server, so losing the last variant reloads into it. */
  if (list.length === 0) {
    navigateWhenIdle(() => {
      location.reload();
    });
    return;
  }
  const count = document.querySelector(".toolbar-left .meta");
  if (count)
    count.textContent =
      list.length + (list.length === 1 ? " variant" : " variants");
  const seen: Record<string, boolean> = {};

  list.forEach((item, index) => {
    seen[item.file] = true;
    let node = stage.querySelector<HTMLElement>(
      '.variant[data-file="' + CSS.escape(item.file) + '"]',
    );

    if (!node) {
      node = makeVariant(item);
      if (!node) return;
      stage.insertBefore(node, stage.children[index] || null);
      mountVariant(node);
    } else {
      const shown = variantWidth(node);
      const edited =
        node.dataset.mtime && node.dataset.mtime !== String(item.mtime);
      node.dataset.width = String(item.width);
      if (item.widthOverride) {
        node.dataset.widthOverride = String(item.widthOverride);
      } else {
        delete node.dataset.widthOverride;
      }
      if (edited) {
        node.dataset.vh = String((item.height || refHeight) / 100);
        node.dataset.height = item.height ? String(item.height) : "";
        node.dataset.src = variantUrl(item.file) + "?v=" + item.mtime;
        applyVariantWidth(node);
        loadVariant(node);
        announceChange(item.file);
      } else if (variantWidth(node) !== shown) {
        /** A width set elsewhere leaves the file's `mtime` alone. */
        applyVariantWidth(node);
        scheduleLayout();
        if (node.dataset.loaded === "true") loadVariant(node);
      }
    }

    node.dataset.mtime = String(item.mtime);
  });

  stage.querySelectorAll<HTMLElement>(".variant").forEach((node) => {
    if (seen[node.dataset.file as string]) return;
    node.remove();
    announceChange(node.dataset.file as string);
  });

  const files = list.map((item) => {
    return item.file;
  });
  if (!unsaved()) setSavedOrder(files.slice());
  applyOrder(unsaved() ? mergeOrder(files) : files);
};

/**
 * The two layouts are drawn on the server from different markup, so a tab
 * still showing the other one reloads into the new one, on the same page.
 * True when a navigation was started. Shared with the single view.
 */
export const followLayoutChange = (
  payload: {
    layout?: ProjectLayout;
  } | null,
): boolean => {
  if (!payload || !payload.layout || payload.layout === layout) return false;
  navigateWhenIdle(() => {
    location.reload();
  });
  return true;
};

/**
 * The tabs are drawn on the server, so a changed list of pages reloads the
 * view, or leaves for the root page when this one is no longer listed. The
 * switch for the tabs alone is followed in place. True when a navigation was
 * started. Shared with the single view.
 */
export const followPagesChange = (
  payload: {
    pages?: ProjectPages;
  } | null,
): boolean => {
  const current = canvasShared.pages || pages;
  if (
    !payload ||
    !payload.pages ||
    JSON.stringify(payload.pages) === JSON.stringify(current)
  ) {
    return false;
  }
  const shown =
    !page ||
    (payload.pages.enabled &&
      payload.pages.list.some((entry) => {
        return entry.dir === page;
      }));
  const sameList =
    JSON.stringify({ ...payload.pages, enabled: current.enabled }) ===
    JSON.stringify(current);
  if (shown && sameList) {
    applyPagesEnabled(payload.pages.enabled);
    return false;
  }
  navigateWhenIdle(() => {
    if (shown) location.reload();
    else location.href = "/projects/" + encodeURIComponent(slug);
  });
  return true;
};

/** Nothing replays what changed while the stream was down, so it is fetched. */
const refreshNotes = async () => {
  try {
    const response = await fetch(notesUrl(), {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Status " + response.status);
    const payload = await response.json();
    if (payload && Array.isArray(payload.notes)) setNotes(payload.notes);
  } catch (error) {
    console.error("Could not refresh the notes", error);
  }
};

/**
 * An open EventSource can keep the page out of the back/forward cache,
 * so the stream is dropped when the page is hidden and picked up again
 * if the browser restores it.
 */
export const initLiveUpdates = () => {
  let source: EventSource | null = null;
  let liveLost = false;

  const disconnectLive = () => {
    if (!source) return;
    source.close();
    source = null;
  };

  const connectLive = () => {
    if (source || typeof EventSource === "undefined") return;
    source = new EventSource(
      "/api/watch?slug=" +
        encodeURIComponent(slug) +
        (page ? "&page=" + encodeURIComponent(page) : ""),
    );
    source.addEventListener("open", () => {
      retryFailedVariants();
      if (liveLost) refreshNotes();
      liveLost = false;
      hideConnectionLost();
    });
    source.addEventListener("error", () => {
      /** The browser only gives up for good on an answer like a 404. */
      if (source && source.readyState === EventSource.CLOSED) {
        disconnectLive();
        showConnectionLost("Live updates stopped. Reload the page.");
        return;
      }
      if (liveLost) return;
      liveLost = true;
      showConnectionLost("Lost the connection to live updates");
    });
    source.addEventListener("state", (event) => {
      /**
       * A page created here already navigates to itself; the reload the
       * changed list would trigger cancels that navigation.
       */
      if (canvasShared.leaving) return;
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch (error) {
        console.error(error);
        return;
      }
      if (followLayoutChange(payload) || followPagesChange(payload)) return;
      if (payload && payload.variants) {
        syncVariants(payload.variants);
        renderNotes();
      }
    });
    source.addEventListener("notes", (event) => {
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch (error) {
        console.error("Could not read the notes event", error);
        return;
      }
      if (!payload || (payload.page || "") !== page) return;
      /** The file may be half-edited by hand, so the last good notes stay. */
      if (payload.error) {
        console.error("Could not read the notes: " + payload.error);
        return;
      }
      if (Array.isArray(payload.notes)) setNotes(payload.notes);
    });
  };

  if (!document.hidden) connectLive();
  window.addEventListener("pagehide", disconnectLive);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) connectLive();
  });
  /** A hidden tab holds no stream; the first update on return catches it up. */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      disconnectLive();
      return;
    }
    if (source) return;
    connectLive();
    refreshNotes();
  });
};

import { swapWhenLoaded } from "@/scripts/canvas/frame-swap";
import { variantUrl } from "@/scripts/canvas/frames";
import {
  followLayoutChange,
  followPagesChange,
} from "@/scripts/canvas/live-updates";
import { placeMenu, syncMoveButtons } from "@/scripts/canvas/menus";
import {
  applyOrder,
  mergeOrder,
  moveTo,
  order,
  saveOrder,
  setSavedOrder,
  unsaved,
} from "@/scripts/canvas/order";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import {
  followNotesEvent,
  initSingleNotes,
  refreshSingleNotes,
} from "@/scripts/canvas/single-notes";
import { initTabDrag } from "@/scripts/canvas/single-tab-drag";
import {
  initFrameHeight,
  initSingleOrder,
  initSingleVariantData,
  initSingleWidth,
  seedFrameHeight,
  showTabWidth,
  syncTabSize,
  tabFor,
} from "@/scripts/canvas/single-view-actions";
import {
  deleteVariant,
  duplicateVariant,
  exportVariant,
  renameVariant,
} from "@/scripts/canvas/variant-actions";
import { transform } from "@/scripts/canvas/variant-html";
import {
  SINGLE_STEP_KEYS,
  stepFile,
  stepForKey,
  stepKeysBlocked,
} from "@/scripts/canvas/variant-steps";
import { variantWidth } from "@/scripts/canvas/widths";
import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";
import { keepFocusInView } from "@/scripts/common/keep-focus-in-view";
import type { VariantInfo } from "@/utils/project-variants";

const { slug, page, refHeight, pageDir: diskDir } = readProjectData();

const RETRY_MESSAGE = 6;

export type VariantItem = Pick<
  VariantInfo,
  "file" | "width" | "widthOverride" | "height" | "mtime"
>;

/** The code view shows a file on its own, apart from the frame. */
const announceChange = (file: string) => {
  document.dispatchEvent(
    new CustomEvent("firecanvas:variant-changed", { detail: { file } }),
  );
};

/**
 * The address names the variant on screen, so a reload or a copied link opens
 * on it. Replaced rather than pushed, for the reason the frames are rebuilt.
 */
const rememberVariant = (file: string) => {
  try {
    const url = new URL(location.href);
    url.searchParams.set("variant", file);
    history.replaceState(
      history.state,
      "",
      url.pathname + url.search + url.hash,
    );
  } catch (error) {
    console.error(error);
  }
};

export const initSingleView = () => {
  const sidebar = document.querySelector<HTMLElement>(".single-sidebar");
  const stage = document.querySelector<HTMLElement>(".single-stage");
  if (!stage || !sidebar) return;

  keepFocusInView(sidebar);
  initSingleVariantData();

  let currentTitle = "";

  /**
   * Every variant gets its own frame. Pointing one frame at each variant
   * in turn writes an entry into the session history, and the back button
   * would then step through them instead of leaving the project.
   */
  const showVariant = (
    html: string,
    title: string,
    vw: number,
    failed = false,
  ) => {
    const current = stage.querySelector<HTMLIFrameElement>(
      "iframe:not([data-incoming])",
    );
    if (!current) return;

    /** Cloned to keep Astro's scoped style attribute - see the canvas. */
    const frame = current.cloneNode(false) as HTMLIFrameElement;
    frame.title = title;
    delete frame.dataset.ready;
    delete frame.dataset.incoming;
    seedFrameHeight(frame, title);
    frame.removeAttribute("srcdoc");
    frame.srcdoc = html;
    const markReady = () => {
      frame.dataset.ready = "true";
    };
    if (vw > 0) {
      stage.style.setProperty("--single-variant-width", vw * 100 + "px");
    } else {
      stage.style.removeProperty("--single-variant-width");
    }
    /** The same variant drawn again keeps its page on screen until the new one is in. */
    if (
      current.dataset.ready === "true" &&
      current.title === title &&
      !failed
    ) {
      swapWhenLoaded(current, frame, markReady, () => {});
      return;
    }
    frame.addEventListener("load", markReady);
    // a frame that never fires load must not stay invisible
    setTimeout(markReady, 2500);
    current.replaceWith(frame);
  };

  /** Only the latest request may fill the frame: a slower, older one is dropped. */
  let loadSeq = 0;
  /** Set while the frame shows an error; any newer load makes it obsolete. */
  let retryLoad: (() => void) | null = null;

  const loadVariant = (url: string, vw: number, vh: number) => {
    const seq = ++loadSeq;
    const title = currentTitle;
    retryLoad = null;
    let abs;
    try {
      abs = new URL(url, location.href).href;
    } catch (error) {
      console.error(error);
      abs = url;
    }
    const baseHref = abs.replace(/[^/]+(?:\?[^/]*)?$/, "");
    fetch(url, { signal: AbortSignal.timeout(10000) })
      .then((r) => {
        return r.ok ? r.text() : Promise.reject(r.status);
      })
      .then((html) => {
        if (seq !== loadSeq) return;
        showVariant(transform(html, baseHref, vw, vh), title, vw);
      })
      .catch((reason) => {
        console.error(reason);
        if (seq !== loadSeq) return;
        retryLoad = () => {
          loadVariant(url, vw, vh);
        };
        showVariant(
          '<!doctype html><meta charset="utf-8"><body style="margin:0;font:13px/1.5 system-ui;padding:2rem;color:#b00">Could not load ' +
            url +
            " (" +
            reason +
            ')<br><button type="button" style="margin-top:.75rem" onclick="parent.postMessage({__fc:' +
            RETRY_MESSAGE +
            "},'*')\">Retry</button></body>",
          title,
          vw,
          true,
        );
      });
  };

  /** The frame is sandboxed without an origin, so its Retry can only post. */
  window.addEventListener("message", (event) => {
    if (!event.data || event.data.__fc !== RETRY_MESSAGE) return;
    const frame = stage.querySelector("iframe");
    if (frame && frame.contentWindow === event.source) retryLoad?.();
  });

  const initialTab = document.querySelector<HTMLElement>(
    '.single-tab[data-active="true"]',
  );
  if (stage.dataset.src) {
    currentTitle = initialTab ? (initialTab.dataset.file as string) : "";
    loadVariant(
      stage.dataset.src,
      initialTab ? parseFloat(initialTab.dataset.vw as string) : 0,
      initialTab ? parseFloat(initialTab.dataset.vh as string) : 0,
    );
  }
  /** The toolbar is drawn with the first variant's width, and the list starts at its top. */
  if (initialTab) {
    showTabWidth(initialTab);
    initialTab.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  const activeTab = () => {
    return sidebar.querySelector<HTMLElement>(
      '.single-tab[data-active="true"]',
    );
  };

  const activeFile = () => {
    const active = activeTab();
    return active ? (active.dataset.file as string) : null;
  };

  const selectTab = (tab: HTMLElement, url?: string) => {
    const file = tab.dataset.file;
    if (!file) return;
    currentTitle = file;
    loadVariant(
      url || variantUrl(file),
      parseFloat(tab.dataset.vw as string),
      parseFloat(tab.dataset.vh as string),
    );
    sidebar.querySelectorAll<HTMLElement>(".single-tab").forEach((other) => {
      other.dataset.active = "false";
    });
    tab.dataset.active = "true";
    rememberVariant(file);
    showTabWidth(tab);
    stage.scrollLeft = 0;
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  /** A width is baked into the frame at load, so the frame goes again. */
  const reloadWidth = (tab: HTMLElement) => {
    if (tab.dataset.active === "true") selectTab(tab);
  };

  /**
   * Whichever comes first: the answer to the rename, which relabels the tab
   * in place, or the state from the watcher, which already swapped the tab
   * and moved the selection off it.
   */
  const followRename = (from: string, to: string) => {
    const swapped = tabFor(sidebar, to);
    if (swapped) {
      selectTab(swapped);
      return;
    }
    const tab = tabFor(sidebar, from);
    if (!tab) return;
    tab.dataset.file = to;
    (tab.querySelector(".tab-name") as HTMLElement).textContent = to.replace(
      /\.html$/i,
      "",
    );
    currentTitle = to;
    if (tab.dataset.active === "true") rememberVariant(to);
    const frame = stage.querySelector("iframe");
    if (frame) frame.title = to;
    applyOrder(
      order.map((file) => {
        return file === from ? to : file;
      }),
    );
  };

  sidebar.addEventListener("click", (event) => {
    const tab = (event.target as Element).closest<HTMLElement>(".single-tab");
    if (tab) selectTab(tab);
  });

  const listedFiles = () =>
    Array.prototype.map.call(
      sidebar.querySelectorAll<HTMLElement>(".single-tab"),
      (tab) => {
        return tab.dataset.file;
      },
    ) as string[];

  /** The neighbour's tab in the list's order, or null at either end. */
  const stepTab = (step: number) => {
    const current = activeFile();
    if (!current) return null;
    const next = stepFile(listedFiles(), current, step);
    return next ? tabFor(sidebar, next) : null;
  };

  /** The buttons go round: past the last variant comes the first again. */
  const cycleTab = (step: number) => {
    const current = activeFile();
    const files = listedFiles();
    const at = current ? files.indexOf(current) : -1;
    if (at === -1 || files.length < 2) return null;
    return tabFor(sidebar, files[(at + step + files.length) % files.length]);
  };

  /** The arrows step through the list in its order and stop at either end. */
  document.addEventListener("keydown", (event) => {
    const step = stepForKey(event, SINGLE_STEP_KEYS);
    if (!step || stepKeysBlocked(event)) return;
    event.preventDefault();
    const tab = stepTab(step);
    if (!tab) return;
    const focused = document.activeElement === activeTab();
    selectTab(tab);
    if (focused) tab.focus();
  });

  document.getElementById("single-prev")?.addEventListener("click", () => {
    const tab = cycleTab(-1);
    if (tab) selectTab(tab);
  });
  document.getElementById("single-next")?.addEventListener("click", () => {
    const tab = cycleTab(1);
    if (tab) selectTab(tab);
  });

  // === toolbar menu ===
  const menu = document.getElementById("single-menu");
  const menuButton = document.getElementById("single-menu-btn");
  const openLink = document.getElementById(
    "single-menu-open",
  ) as HTMLAnchorElement | null;

  const filePath = (file: string) => {
    const sep = diskDir.indexOf("\\") === -1 ? "/" : "\\";
    return diskDir ? diskDir + sep + file : "";
  };

  if (menu && menuButton) {
    menu.addEventListener("beforetoggle", (event) => {
      if (event.newState !== "open") return;
      const file = activeFile();
      if (openLink && file) openLink.href = variantUrl(file);
      if (file) syncMoveButtons(menu, file);
      placeMenu(menu, menuButton);
    });

    /** Its height is only known once open, and it decides above or below. */
    menu.addEventListener("toggle", (event) => {
      if (event.newState === "open") placeMenu(menu, menuButton);
    });

    if (openLink) {
      openLink.addEventListener("click", () => {
        menu.hidePopover();
      });
    }

    menu.addEventListener("click", async (event) => {
      const button = (event.target as Element).closest<HTMLElement>(
        "[data-single-action]",
      );
      const file = activeFile();
      if (!button || !file) return;
      const action = button.dataset.singleAction;

      if (action === "path") {
        const target = filePath(file);
        if (!target || !navigator.clipboard) return;
        /** Kept from the first click: a second one would otherwise read "Copied". */
        const label = button.dataset.label || button.textContent || "";
        button.dataset.label = label;
        try {
          await navigator.clipboard.writeText(target);
          button.textContent = "Copied";
          setTimeout(() => {
            button.textContent = label;
            menu.hidePopover();
          }, 900);
          if (window.fcToast) window.fcToast("Path copied");
        } catch (error) {
          console.error(error);
          menu.hidePopover();
          if (window.fcToast)
            window.fcToast("Could not copy the path", "error");
        }
        return;
      }

      /** Stays open like the canvas menu, so a variant can be stepped further. */
      if (action === "move") {
        if (moveTo(file, order.indexOf(file) + Number(button.dataset.move))) {
          saveOrder();
          activeTab()?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
        return;
      }

      menu.hidePopover();

      if (action === "rename") {
        renameVariant(file, (to) => {
          followRename(file, to);
        });
        return;
      }

      if (action === "duplicate") {
        duplicateVariant(file);
        return;
      }

      if (action === "delete") {
        deleteVariant(file, () => {
          return sidebar.querySelectorAll(".single-tab").length === 1;
        });
        return;
      }

      if (action === "code" && window.fcCodeView) {
        window.fcCodeView.open({
          slug: slug,
          file: file,
          path: filePath(file),
          page: page,
        });
        return;
      }

      if (action === "export") {
        const tab = activeTab();
        if (tab) exportVariant(file, tab, stage.querySelector("iframe"));
      }
    });
  }

  /**
   * A press inside the frame never reaches this document, so an open
   * menu is not light-dismissed; the frame taking focus closes it.
   */
  window.addEventListener("blur", () => {
    document
      .querySelectorAll<HTMLElement>("[popover='auto']:popover-open")
      .forEach((open) => {
        open.hidePopover();
      });
  });

  initSingleOrder(sidebar, activeFile);
  initTabDrag(sidebar);
  initFrameHeight(stage);
  initSingleWidth(activeTab, reloadWidth);

  // === live reload (SSE) ===
  /**
   * Cloned from a rendered tab on purpose: an element built from scratch
   * carries no scope attribute, so the styles below would not reach it.
   */
  const makeTab = (item: VariantItem) => {
    const file = item.file;
    const model = sidebar.querySelector(".single-tab");
    let tab: HTMLButtonElement;

    if (model) {
      tab = model.cloneNode(true) as HTMLButtonElement;
    } else {
      tab = document.createElement("button");
      const num = document.createElement("span");
      num.className = "tab-num";
      const name = document.createElement("span");
      name.className = "tab-name";
      tab.appendChild(num);
      tab.appendChild(name);
      Array.prototype.forEach.call(sidebar.attributes, (attr) => {
        if (attr.name.indexOf("data-astro-cid-") === 0) {
          tab.setAttribute(attr.name, attr.value);
        }
      });
    }

    tab.type = "button";
    tab.className = "single-tab";
    tab.dataset.file = file;
    tab.dataset.active = "false";
    syncTabSize(tab, item);
    delete tab.dataset.mtime;
    (tab.querySelector(".tab-name") as HTMLElement).textContent = file.replace(
      /\.html$/i,
      "",
    );
    return tab;
  };

  const syncTabs = (list: VariantItem[]) => {
    /** The empty view is drawn on the server, so losing the last variant reloads into it. */
    if (list.length === 0) {
      location.reload();
      return;
    }
    const count = document.querySelector(".toolbar-left .meta");
    if (count)
      count.textContent =
        list.length + (list.length === 1 ? " variant" : " variants");
    const seen: Record<string, boolean> = {};
    const current = activeFile();
    const currentIndex = Array.prototype.indexOf.call(
      sidebar.querySelectorAll(".single-tab"),
      activeTab(),
    );

    list.forEach((item, index) => {
      seen[item.file] = true;
      let tab = sidebar.querySelector<HTMLElement>(
        '.single-tab[data-file="' + CSS.escape(item.file) + '"]',
      );

      if (!tab) {
        tab = makeTab(item);
        sidebar.insertBefore(tab, sidebar.children[index] || null);
      } else {
        const shown = variantWidth(tab);
        syncTabSize(tab, item);
        const edited =
          tab.dataset.mtime && tab.dataset.mtime !== String(item.mtime);
        if (item.file === current && (edited || variantWidth(tab) !== shown)) {
          loadVariant(
            variantUrl(item.file) + "?t=" + item.mtime,
            variantWidth(tab) / 100,
            (item.height || refHeight) / 100,
          );
        }
        if (edited) announceChange(item.file);
      }

      tab.dataset.mtime = String(item.mtime);
    });

    sidebar.querySelectorAll<HTMLElement>(".single-tab").forEach((tab) => {
      if (seen[tab.dataset.file as string]) return;
      tab.remove();
      announceChange(tab.dataset.file as string);
    });

    const files = list.map((item) => {
      return item.file;
    });
    if (!unsaved()) setSavedOrder(files.slice());
    applyOrder(unsaved() ? mergeOrder(files) : files);

    /** The viewed variant went away: the one that took its place follows. */
    if (!activeFile()) {
      const tabs = sidebar.querySelectorAll<HTMLElement>(".single-tab");
      const next = tabs[Math.min(Math.max(currentIndex, 0), tabs.length - 1)];
      if (next) selectTab(next);
    }

    const active = activeTab();
    if (active) showTabWidth(active);
  };

  /**
   * An open EventSource can keep the page out of the back/forward cache,
   * so the stream is dropped when the page is hidden and picked up again
   * if the browser restores it.
   */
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
      retryLoad?.();
      if (liveLost) refreshSingleNotes();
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
      /** A page created here already navigates to itself; see the canvas. */
      if (canvasShared.leaving) return;
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch (error) {
        console.error(error);
        return;
      }
      if (followLayoutChange(payload) || followPagesChange(payload)) return;
      if (payload && payload.variants) syncTabs(payload.variants);
    });
    source.addEventListener("notes", followNotesEvent);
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
    refreshSingleNotes();
  });

  initSingleNotes();
};

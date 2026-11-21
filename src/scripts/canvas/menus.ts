import { stage } from "@/scripts/canvas/canvas-dom";
import { variantUrl } from "@/scripts/canvas/frames";
import { order } from "@/scripts/canvas/order";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import { view } from "@/scripts/canvas/tile-layout";

const { page, pages: loadedPages } = readProjectData();

/**
 * Keyboard for a popover menu: focus lands on the first entry, the arrows
 * walk a real menu, and Escape or Tab hand the focus back to the button
 * that opened it, which reports the state in `aria-expanded`. A panel of
 * settings (`arrows` false) keeps the arrows for its own fields.
 */
export const wireMenu = (
  menu: HTMLElement | null,
  anchorOf: () => HTMLElement | null,
  arrows: boolean,
) => {
  if (!menu) return;
  let anchor: HTMLElement | null = null;
  const entries = (): HTMLElement[] =>
    Array.prototype.filter.call(
      menu.querySelectorAll(
        arrows ? '[role="menuitem"]' : "button, input, a[href]",
      ),
      (item) => !item.disabled && item.getClientRects().length > 0,
    );
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") anchor = anchorOf();
    if (anchor)
      anchor.setAttribute("aria-expanded", String(event.newState === "open"));
  });
  menu.addEventListener("toggle", (event) => {
    if (event.newState !== "open" || !menu.matches(":popover-open")) return;
    const first = entries()[0];
    if (first && !menu.contains(document.activeElement)) first.focus();
  });
  menu.addEventListener("keydown", (event) => {
    const list = entries();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const leaving =
      event.key === "Escape" ||
      (event.key === "Tab" &&
        (arrows || (event.shiftKey ? at === 0 : at === list.length - 1)));
    if (leaving) {
      if (event.key === "Escape") event.preventDefault();
      if (!arrows && event.key === "Tab") event.preventDefault();
      menu.hidePopover();
      if (anchor && anchor.isConnected) anchor.focus();
      return;
    }
    if (!arrows || list.length === 0) return;
    let next = null;
    if (event.key === "ArrowDown")
      next = list[at === -1 ? 0 : (at + 1) % list.length];
    else if (event.key === "ArrowUp")
      next = list[at <= 0 ? list.length - 1 : at - 1];
    else if (event.key === "Home") next = list[0];
    else if (event.key === "End") next = list[list.length - 1];
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
};

export const variantMenu = document.getElementById("variant-menu");
const variantMenuLink = document.getElementById(
  "variant-menu-open",
) as HTMLAnchorElement | null;
const menuFull = document.getElementById("variant-menu-full");
const menuSteps = document.getElementById("variant-menu-steps");
const MENU_WIDTH = 192;
const MENU_GAP = 6;
export let menuFile: string | null = null;

export const viewMenu = document.getElementById("view-menu");
export const widthMenu = document.getElementById("width-menu");

export const closeVariantMenu = () => {
  [variantMenu, widthMenu, viewMenu].forEach((menu) => {
    if (menu && menu.matches(":popover-open")) menu.hidePopover();
  });
};

export let openPanel: HTMLElement | null = null;
export let openAnchor: HTMLElement | null = null;
/** The note editor stays open beside the menus, so it is tracked on its own. */
let trackNoteEditor: (() => void) | null = null;

export const setOpenPanel = (menu: HTMLElement | null) => {
  openPanel = menu;
};

export const setOpenAnchor = (anchor: HTMLElement | null) => {
  openAnchor = anchor;
};

export const setTrackNoteEditor = (track: () => void) => {
  trackNoteEditor = track;
};

/**
 * A popover paints in the top layer, so its box is placed against the
 * button by hand; the width is pinned in CSS to keep the maths simple.
 * That also keeps the menu readable at any canvas zoom.
 */
export const placeMenu = (menu: HTMLElement, button: HTMLElement) => {
  const box = button.getBoundingClientRect();
  const width = menu.offsetWidth || MENU_WIDTH;
  const height = menu.offsetHeight;
  const below = box.bottom + MENU_GAP;
  const limit = document.documentElement.clientHeight - MENU_GAP;
  let top = below;
  if (below + height > limit) {
    const above = box.top - MENU_GAP - height;
    top = above >= MENU_GAP ? above : Math.max(MENU_GAP, limit - height);
  }
  menu.style.top = top + "px";
  menu.style.left =
    Math.min(
      Math.max(MENU_GAP, box.right - width),
      document.documentElement.clientWidth - width - MENU_GAP,
    ) + "px";
};

export const openMenu = (menu: HTMLElement, button: HTMLElement) => {
  openPanel = menu;
  openAnchor = button;
  menu.showPopover();
  placeMenu(menu, button);
};

/** The menu belongs to its button, so it travels with the canvas. */
export const trackMenu = () => {
  if (trackNoteEditor) trackNoteEditor();
  if (!openPanel || !openAnchor) return;
  if (!openPanel.matches(":popover-open")) return;
  placeMenu(openPanel, openAnchor);
};

/**
 * An open popover is light-dismissed by the press that lands outside
 * it - including the press on the button that opened it. By the time
 * the click arrives the menu is already shut, and reopening it there
 * would make the button impossible to toggle off. Noted in the capture
 * phase, which runs before the dismissal.
 */
let dismissedBy: Element | null = null;

export const reopening = (button: Element) => {
  if (dismissedBy !== button) return false;
  dismissedBy = null;
  return true;
};

/**
 * The three buttons sit in the menu only while the bar is without
 * them, and stepping through an order means nothing once the tiles are
 * placed by hand.
 */
export const syncMenuActions = (file: string) => {
  if (!variantMenu) return;
  if (menuFull) menuFull.hidden = !view.noButtons;
  if (menuSteps) menuSteps.hidden = !view.noButtons || view.free;
  syncMoveButtons(variantMenu, file);
  syncMovePage(variantMenu);
};

/** The pages a variant can go to: with the tabs off, none is on offer. */
export const otherPages = () => {
  const pages = canvasShared.pages || loadedPages;
  if (!pages.enabled) return [];
  return [{ dir: "", name: pages.rootName }, ...pages.list].filter(
    (entry) => entry.dir !== page,
  );
};

export const syncMovePage = (menu: HTMLElement) => {
  const item = menu.querySelector<HTMLElement>(
    '[data-variant-action="move-page"], [data-single-action="move-page"]',
  );
  if (item) item.hidden = otherPages().length === 0;
};

/** A step that would leave the order is switched off. */
export const syncMoveButtons = (menu: HTMLElement, file: string) => {
  const at = order.indexOf(file);
  menu.querySelectorAll<HTMLButtonElement>("[data-move]").forEach((item) => {
    const target = at + Number(item.dataset.move);
    item.disabled = at === -1 || target < 0 || target >= order.length;
  });
};

/** The menus' keyboard and dismissal, which need no canvas: the single view shares them. */
export const initMenuPanels = () => {
  [variantMenu, widthMenu, viewMenu].forEach((menu) => {
    if (!menu) return;
    menu.addEventListener("toggle", (event) => {
      if (event.newState === "closed" && openPanel === menu) {
        openPanel = null;
        openAnchor = null;
      }
    });
    wireMenu(menu, () => openAnchor, menu !== viewMenu);
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      const trigger =
        event.target && (event.target as Element).closest
          ? (event.target as Element).closest(
              ".variant-menu-btn, .variant-size, #view-btn, #single-width-btn, .note-pin",
            )
          : null;
      dismissedBy =
        trigger &&
        openAnchor === trigger &&
        openPanel &&
        openPanel.matches(":popover-open")
          ? trigger
          : null;
    },
    true,
  );
};

export const initMenus = () => {
  initMenuPanels();

  stage.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      ".variant-menu-btn",
    );
    if (!button || !variantMenu) return;
    event.stopPropagation();
    const host = button.closest<HTMLElement>(".variant");
    if (!host) return;
    if (reopening(button)) return;

    menuFile = host.dataset.file as string;
    if (variantMenuLink) variantMenuLink.href = variantUrl(menuFile);
    syncMenuActions(menuFile);
    openMenu(variantMenu, button);
  });
};

export const initMenuResize = () => {
  window.addEventListener("resize", closeVariantMenu);
};

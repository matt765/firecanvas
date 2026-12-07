import { heights, initHeights } from "@/scripts/canvas/heights";
import {
  initResetButton,
  initShareButton,
  resetSingleSettings,
} from "@/scripts/canvas/layout-controls";
import {
  initMenuPanels,
  initMenuResize,
  openMenu,
  reopening,
  syncMoveButtons,
  syncMovePage,
  viewMenu,
} from "@/scripts/canvas/menus";
import {
  applyOrder,
  order,
  setOrderListener,
  setSavedOrder,
} from "@/scripts/canvas/order";
import { readProjectData } from "@/scripts/canvas/project-data";
import type { VariantItem } from "@/scripts/canvas/single-view";
import { initTileLayout } from "@/scripts/canvas/tile-layout";
import { moveVariantToPage } from "@/scripts/canvas/variant-actions";
import {
  applyVariantWidth,
  initWidthChoices,
  openWidthMenu,
  saveProjectWidth,
  variantWidth,
} from "@/scripts/canvas/widths";
import { initCommonWidthDialog } from "@/scripts/dialogs/common-width-dialog";

const { refHeight } = readProjectData();

const widthButton = document.getElementById("single-width-btn");

/**
 * A rename or a delete here carries what this browser keeps per file name,
 * as it does on the canvas, so that state is read even with no canvas drawn.
 */
export const initSingleVariantData = () => {
  initTileLayout();
  initHeights();
};

export const tabFor = (sidebar: HTMLElement, file: string) => {
  return sidebar.querySelector<HTMLElement>(
    '.single-tab[data-file="' + CSS.escape(file) + '"]',
  );
};

/** A tab holds the width data of a tile, so the canvas code reads it the same way. */
export const syncTabSize = (tab: HTMLElement, item: VariantItem) => {
  tab.dataset.width = String(item.width);
  if (item.widthOverride) {
    tab.dataset.widthOverride = String(item.widthOverride);
  } else {
    delete tab.dataset.widthOverride;
  }
  applyVariantWidth(tab);
  tab.dataset.vh = String((item.height || refHeight) / 100);
  tab.dataset.height = item.height ? String(item.height) : "";
};

/**
 * A frame starts from the canvas's last reading, as a tile does. It is a clone
 * of the previous frame, so without this it would carry that variant's height.
 */
export const seedFrameHeight = (frame: HTMLIFrameElement, file: string) => {
  if (heights[file] > 0) frame.dataset.contentHeight = String(heights[file]);
  else delete frame.dataset.contentHeight;
};

/** The variant export needs the whole page, which only the frame can measure. */
export const initFrameHeight = (stage: HTMLElement) => {
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.__fc !== 1 || typeof data.h !== "number") return;
    /** A redrawn variant loads behind the frame it replaces, so both are searched. */
    stage.querySelectorAll("iframe").forEach((frame) => {
      if (frame.contentWindow === event.source) {
        frame.dataset.contentHeight = String(data.h);
      }
    });
  });
};

export const showTabWidth = (tab: HTMLElement) => {
  if (widthButton) widthButton.textContent = variantWidth(tab) + " px";
};

/** The watcher hands back the saved widths, and the view follows them from there. */
const setSingleCommonWidth = async (width: number) => {
  if ((await saveProjectWidth(width)) && window.fcToast) {
    window.fcToast("Every variant set to " + width + " px");
  }
};

export const initSingleWidth = (
  activeTab: () => HTMLElement | null,
  reload: (tab: HTMLElement) => void,
) => {
  initMenuPanels();
  initMenuResize();
  initWidthChoices();
  initShareButton();
  initResetButton(resetSingleSettings);
  initCommonWidthDialog(setSingleCommonWidth);
  const viewButton = document.getElementById("view-btn");
  if (viewButton && viewMenu) {
    viewButton.addEventListener("click", () => {
      if (!reopening(viewButton)) openMenu(viewMenu as HTMLElement, viewButton);
    });
  }
  if (!widthButton) return;
  widthButton.addEventListener("click", () => {
    const tab = activeTab();
    if (!tab || reopening(widthButton)) return;
    openWidthMenu(tab, widthButton, reload);
  });
};

/** The tabs follow the shared order, whoever changed it: a step, the folder or a refused save. */
export const initSingleOrder = (
  sidebar: HTMLElement,
  activeFile: () => string | null,
) => {
  const menu = document.getElementById("single-menu");

  if (menu) {
    menu.addEventListener("beforetoggle", (event) => {
      if (event.newState === "open") syncMovePage(menu);
    });
    menu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest(
        '[data-single-action="move-page"]',
      );
      const file = activeFile();
      if (!item || !file) return;
      moveVariantToPage(file, () => {
        return sidebar.querySelectorAll(".single-tab").length === 1;
      });
    });
  }

  setOrderListener(() => {
    order.forEach((file) => {
      const tab = tabFor(sidebar, file);
      if (tab) sidebar.appendChild(tab);
    });
    sidebar.querySelectorAll(".single-tab").forEach((tab, i) => {
      const num = tab.querySelector(".tab-num");
      if (num) num.textContent = String(i + 1).padStart(2, "0");
    });
    const file = activeFile();
    if (menu && file) syncMoveButtons(menu, file);
  });

  const files = Array.prototype.map.call(
    sidebar.querySelectorAll<HTMLElement>(".single-tab"),
    (tab) => {
      return tab.dataset.file;
    },
  ) as string[];
  setSavedOrder(files.slice());
  applyOrder(files);
};

import { stage, wrap } from "@/scripts/canvas/canvas-dom";
import {
  initCopyPath,
  initDeleteProject,
  initEmptyLive,
  initRenameProject,
} from "@/scripts/canvas/empty-project";
import { initFrames } from "@/scripts/canvas/frames";
import {
  initLayoutControls,
  initViewActions,
} from "@/scripts/canvas/layout-controls";
import { initLayoutSwitch } from "@/scripts/canvas/layout-switch";
import { initLiveFrames } from "@/scripts/canvas/live-frames";
import { initLiveUpdates } from "@/scripts/canvas/live-updates";
import { initMenuResize, initMenus } from "@/scripts/canvas/menus";
import { initNotes } from "@/scripts/canvas/notes";
import { initDragReorder, initOrder, startOrder } from "@/scripts/canvas/order";
import { initPageTabs } from "@/scripts/canvas/page-tabs";
import { initPages } from "@/scripts/canvas/pages";
import { initSingleView } from "@/scripts/canvas/single-view";
import { firstRow, initTileLayout } from "@/scripts/canvas/tile-layout";
import {
  apply,
  initTransform,
  setOpeningView,
  startView,
} from "@/scripts/canvas/transform";
import { initVariantActions } from "@/scripts/canvas/variant-actions";
import { initViewer } from "@/scripts/canvas/viewer";
import { initWidthMenu } from "@/scripts/canvas/widths";
import { initCommonWidthDialog } from "@/scripts/dialogs/common-width-dialog";

/**
 * One dialog, three ways in: the canvas menu, the empty project and the
 * single view. Wired here rather than in either layout's own script, since
 * only this one runs on every layout.
 */
const initDesignSystemButtons = () => {
  document
    .querySelectorAll<HTMLElement>(".js-design-system")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const menu = button.closest<HTMLElement>("[popover]");
        if (menu && menu.matches(":popover-open")) menu.hidePopover();
        if (window.fcDesignSystem) window.fcDesignSystem.open();
      });
    });
};

/**
 * A button pressed with the mouse lets go of the focus, so Space resets the
 * canvas instead of pressing it again. Keyboard clicks (detail 0) keep it,
 * and dialogs and the settings drawer manage their own focus.
 */
const initButtonBlur = () => {
  document.addEventListener("click", (event) => {
    if (event.detail === 0) return;
    const button =
      event.target instanceof Element ? event.target.closest("button") : null;
    if (!button || button.closest("dialog, [data-vaul-drawer]")) return;
    button.blur();
  });
};

/** The canvas, in the order its parts were always wired. */
const initCanvas = () => {
  if (!wrap || !stage) return;

  initFrames();
  initViewer();
  initMenus();
  initWidthMenu();
  initMenuResize();
  initVariantActions();
  initTransform();
  initOrder();
  initTileLayout();
  startOrder();
  initLayoutControls();
  initCommonWidthDialog();
  initViewActions();
  initDragReorder();
  initNotes();
  initLiveUpdates();
  initLiveFrames();

  /** Fitted to the tiles just placed, before the canvas is first shown. */
  startView(firstRow());
  apply();
  setOpeningView(() => startView(firstRow()));
};

const announceMissingPage = () => {
  const params = new URLSearchParams(location.search);
  if (!params.has("pagenotfound")) return;
  params.delete("pagenotfound");
  const query = params.toString();
  history.replaceState(
    history.state,
    "",
    location.pathname + (query ? "?" + query : "") + location.hash,
  );
  document.addEventListener("DOMContentLoaded", () => {
    if (window.fcToast) window.fcToast("Page not found", "error");
  });
};

export const initProjectPage = () => {
  announceMissingPage();
  initDeleteProject();
  initRenameProject();
  initCopyPath();
  initDesignSystemButtons();
  initButtonBlur();
  initPages();
  initLayoutSwitch();
  initPageTabs();
  initEmptyLive();

  initCanvas();
  initSingleView();
};

import { stage } from "@/scripts/canvas/canvas-dom";
import {
  applyHeightAll,
  CROP_SCROLL_KEY,
  cropScroll,
  DEFAULT_FIXED_HEIGHT,
  HEIGHT_KEY,
  initCropScroll,
  MODE_KEY,
  setHeightSettings,
  updateHeightUI,
} from "@/scripts/canvas/frames";
import {
  closeVariantMenu,
  openMenu,
  reopening,
  viewMenu,
} from "@/scripts/canvas/menus";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import {
  DEFAULT_PER_ROW,
  firstRow,
  MAX_PER_ROW,
  readDefaultPerRow,
  readStored,
  ROOT_LAYOUT_KEY,
  saveView,
  scheduleLayout,
  seedPlaces,
  setDefaultPerRow,
  setOwnPerRow,
  view,
  VIEW_KEY,
} from "@/scripts/canvas/tile-layout";
import { apply, startView } from "@/scripts/canvas/transform";
import { applyVariantWidth, saveProjectWidth } from "@/scripts/canvas/widths";

const { slug, projectName, page, pages, projectDir } = readProjectData();

const btnView = document.getElementById("view-btn");
const inputPerRow = document.getElementById(
  "view-per-row",
) as HTMLInputElement | null;
const btnPerRowUp = document.getElementById(
  "per-row-up",
) as HTMLButtonElement | null;
const btnPerRowDown = document.getElementById(
  "per-row-down",
) as HTMLButtonElement | null;
const inputOneRow = document.getElementById(
  "view-one-row",
) as HTMLInputElement | null;
const inputFree = document.getElementById(
  "view-free",
) as HTMLInputElement | null;
const inputCropScroll = document.getElementById(
  "view-crop-scroll",
) as HTMLInputElement | null;
const btnShare = document.getElementById("view-share");
const btnViewReset = document.getElementById("view-reset");

// === canvas layout controls ===

const applyView = () => {
  if (view.free) stage.dataset.free = "true";
  else delete stage.dataset.free;
  if (inputPerRow) {
    inputPerRow.value = String(view.perRow);
    inputPerRow.disabled = view.oneRow || view.free;
    if (btnPerRowUp) btnPerRowUp.disabled = inputPerRow.disabled;
    if (btnPerRowDown) btnPerRowDown.disabled = inputPerRow.disabled;
  }
  if (inputOneRow) {
    inputOneRow.checked = view.oneRow;
    inputOneRow.disabled = view.free;
  }
  if (inputFree) inputFree.checked = view.free;
  if (inputCropScroll) inputCropScroll.checked = cropScroll;
  scheduleLayout();
};

export const initLayoutControls = () => {
  /** A project with no number of its own follows the new default right away. */
  document.addEventListener("firecanvas:default-per-row", (event) => {
    const detail = (event as CustomEvent).detail;
    const next = Math.trunc(Number(detail && detail.perRow));
    if (!(next >= 1 && next <= MAX_PER_ROW)) return;
    setDefaultPerRow(next);
    const own = Math.trunc(Number((readStored(VIEW_KEY) || {}).perRow));
    if (Number.isFinite(own) && own >= 1) return;
    view.perRow = next;
    applyView();
  });

  if (btnView && viewMenu) {
    btnView.addEventListener("click", () => {
      if (reopening(btnView)) return;
      openMenu(viewMenu as HTMLElement, btnView);
    });
  }
  if (inputPerRow) {
    /** Digits only, typed or pasted: nothing else reaches the field. */
    inputPerRow.addEventListener("beforeinput", (event) => {
      let incoming = event.data;
      if (!incoming && event.dataTransfer) {
        incoming = event.dataTransfer.getData("text");
      }
      if (incoming && /\D/.test(incoming)) event.preventDefault();
    });

    inputPerRow.addEventListener("input", () => {
      /** A drop onto the field is the one path around the guard above. */
      const digits = inputPerRow.value.replace(/\D+/g, "");
      if (digits !== inputPerRow.value) inputPerRow.value = digits;
      const next = Math.trunc(Number(digits));
      if (!digits || !Number.isFinite(next) || next < 1 || next > MAX_PER_ROW) {
        return;
      }
      view.perRow = next;
      setOwnPerRow(true);
      saveView();
      scheduleLayout();
    });

    /**
     * An empty or out-of-range entry is refused above, which would leave
     * the field showing a number the canvas is not using.
     */
    inputPerRow.addEventListener("blur", () => {
      inputPerRow.value = String(view.perRow);
    });

    const HOLD_DELAY = 400;
    const HOLD_RATE = 70;
    let holdDelay: ReturnType<typeof setTimeout> | undefined;
    let holdTimer: ReturnType<typeof setInterval> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;

    /**
     * Both steppers and the arrow keys end at the handler above. Reports
     * whether it actually moved, so a hold stops at the ends of the range
     * instead of running against them.
     */
    const stepPerRow = (by: number) => {
      const current = Math.trunc(Number(inputPerRow.value));
      const from = Number.isFinite(current) ? current : DEFAULT_PER_ROW;
      const next = Math.min(MAX_PER_ROW, Math.max(1, from + by));
      if (next === current) return false;
      inputPerRow.value = String(next);
      if (stage) {
        stage.dataset.stepping = "true";
        clearTimeout(settleTimer);
        /** Left on long enough for the last move to finish easing. */
        settleTimer = setTimeout(() => {
          delete stage.dataset.stepping;
        }, 300);
      }
      inputPerRow.dispatchEvent(new Event("input"));
      return true;
    };

    const stopHold = () => {
      clearTimeout(holdDelay);
      clearInterval(holdTimer);
      holdDelay = undefined;
      holdTimer = undefined;
    };

    /** One step, a pause that proves it was a hold, then run. */
    const startHold = (by: number) => {
      stopHold();
      if (!stepPerRow(by)) return;
      holdDelay = setTimeout(() => {
        holdTimer = setInterval(() => {
          if (!stepPerRow(by)) stopHold();
        }, HOLD_RATE);
      }, HOLD_DELAY);
    };

    const holdStepper = (button: HTMLElement | null, by: number) => {
      if (!button) return;
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        /** Also keeps the press from firing a click that steps again. */
        event.preventDefault();
        startHold(by);
      });
      /** A pointer press never reaches this; a keyboard one only does. */
      button.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        stepPerRow(by);
      });
    };

    holdStepper(btnPerRowUp, 1);
    holdStepper(btnPerRowDown, -1);

    /** Released anywhere, or the window taken away: the run is over. */
    window.addEventListener("pointerup", stopHold);
    window.addEventListener("pointercancel", stopHold);
    window.addEventListener("blur", stopHold);

    inputPerRow.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      stepPerRow(event.key === "ArrowUp" ? 1 : -1);
    });
  }
  if (inputOneRow) {
    inputOneRow.addEventListener("change", () => {
      view.oneRow = inputOneRow.checked;
      saveView();
      applyView();
    });
  }
  if (inputFree) {
    inputFree.addEventListener("change", () => {
      view.free = inputFree.checked;
      if (view.free) seedPlaces();
      saveView();
      applyView();
    });
  }

  initCropScroll(inputCropScroll);
};

/** What this project keeps in this browser, on every page, back to a first visit. */
const clearStoredSettings = () => {
  try {
    localStorage.removeItem(VIEW_KEY);
    localStorage.removeItem(ROOT_LAYOUT_KEY);
    ((canvasShared.pages || pages).list || []).forEach((entry) => {
      localStorage.removeItem(ROOT_LAYOUT_KEY + "/" + entry.dir);
    });
    localStorage.removeItem(MODE_KEY);
    localStorage.removeItem(HEIGHT_KEY);
    localStorage.removeItem(CROP_SCROLL_KEY);
  } catch (error) {
    console.error(error);
  }

  setDefaultPerRow(readDefaultPerRow());
  view.perRow = DEFAULT_PER_ROW;
  setOwnPerRow(false);
  view.oneRow = false;
  view.free = false;
  view.places = {};
  setHeightSettings("auto", DEFAULT_FIXED_HEIGHT, false);
};

/**
 * The single view shows none of the canvas settings, so clearing what is
 * stored is all it needs; the watcher hands back the cleared widths.
 */
export const resetSingleSettings = () => {
  clearStoredSettings();
  return saveProjectWidth(0);
};

/**
 * Everything this project remembers, back to what a first visit shows.
 * The order of the variants is the one thing kept.
 */
const resetAllSettings = async () => {
  clearStoredSettings();

  const overridden: HTMLElement[] = Array.prototype.slice.call(
    stage.querySelectorAll(".variant[data-width-override]"),
  );
  overridden.forEach((node) => {
    delete node.dataset.widthOverride;
    applyVariantWidth(node);
  });

  updateHeightUI();
  applyHeightAll();

  startView(firstRow());
  apply();

  applyView();

  /**
   * The widths live beside the project rather than in this browser, so
   * clearing them in the page is only half of it: left on disk, the next
   * visit would bring every one of them back.
   */
  return saveProjectWidth(0);
};

export const initShareButton = () => {
  if (!btnShare) return;
  btnShare.addEventListener("click", () => {
    closeVariantMenu();
    if (!window.fcShareProject) return;
    window.fcShareProject.open({
      slug: slug,
      name: projectName,
      path: projectDir,
      page: page,
    });
  });
};

/** The same reset in both views; each passes what resetting means for it. */
export const initResetButton = (reset: () => Promise<boolean>) => {
  if (!btnViewReset) return;
  btnViewReset.addEventListener("click", () => {
    closeVariantMenu();
    if (!window.fcDialog) return;
    window.fcDialog.open({
      title: "Reset all settings",
      text:
        "This action resets all data saved in the local storage of this browser for this project on all of its pages, in both the canvas view and the single variant view:\n\n" +
        "• Variants per row\n" +
        "• All in one row\n" +
        "• Free placement and the Free placement positions of your variants\n" +
        "• Fixed height and its height in px\n" +
        "• Scrollbar on fixed height\n\n" +
        "Additionally, it resets the widths you set for variants yourself, which are saved in the project's _project.json file.\n\n" +
        "The order of variants, notes and chosen design system stay as they are.",
      confirmLabel: "Reset",
      danger: true,
      wide: true,
      onConfirm: async () => {
        if (await reset()) {
          if (window.fcToast) window.fcToast("Settings reset");
        }
        return null;
      },
    });
  });
};

export const initViewActions = () => {
  initShareButton();
  initResetButton(resetAllSettings);

  if (view.free) seedPlaces();
  applyView();
};

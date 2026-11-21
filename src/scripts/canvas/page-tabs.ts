import { addButton, pages, sendPages } from "@/scripts/canvas/pages";
import { canvasShared } from "@/scripts/canvas/project-data";

interface TabDrag {
  slot: HTMLElement;
  x: number;
  y: number;
  grabX: number;
  moved: boolean;
  home?: number;
  width?: number;
  minLeft?: number;
  maxLeft?: number;
  before?: string[];
  centers?: number[];
}

/**
 * A tab passes a neighbour when its leading edge crosses that neighbour's
 * centre. Going by the dragged tab's own centre would never let a wide tab
 * past a narrow one at the end of the row, where it stops at the edge.
 */
export const tabPlace = (
  centers: number[],
  home: number,
  left: number,
  right: number,
) => {
  return centers.filter((at, index) => {
    return at < (index < home ? left : right);
  }).length;
};

/**
 * Dragging a tab reorders the pages. The root tab is neither dragged nor
 * passed, so it stays first. The new order shows at once and is handed to
 * the live view through `canvasShared.pages`, so this view does not
 * reload on its own change; a refused save puts the tabs back.
 */
export const initPageTabs = () => {
  const tabs = document.querySelector<HTMLElement>(".page-tabs");
  const TAB_DRAG_THRESHOLD = 5;
  let tabDrag: TabDrag | null = null;
  let savingTabs = false;
  let suppressTabClick = false;

  const movableSlots = (): HTMLElement[] => {
    return Array.prototype.filter.call(
      (tabs as HTMLElement).querySelectorAll(".page-slot"),
      (slot) => {
        return slot.dataset.pageDir !== "";
      },
    );
  };

  const slotDirs = () => {
    return movableSlots().map((slot) => {
      return slot.dataset.pageDir as string;
    });
  };

  const measureSlots = (slots: HTMLElement[]) => {
    const rects = new Map<HTMLElement, DOMRect>();
    slots.forEach((slot) => {
      rects.set(slot, slot.getBoundingClientRect());
    });
    return rects;
  };

  /** Where each tab was, played back to where it now is. */
  const flipSlots = (rects: Map<HTMLElement, DOMRect>) => {
    rects.forEach((was, slot) => {
      const dx = was.left - slot.getBoundingClientRect().left;
      if (!dx) return;
      slot.classList.remove("shifting");
      slot.style.transform = "translateX(" + dx + "px)";
      requestAnimationFrame(() => {
        slot.classList.add("shifting");
        slot.style.transform = "";
      });
    });
  };

  const draggedLeft = (x: number) => {
    const drag = tabDrag as TabDrag;
    return Math.min(
      Math.max(x - drag.grabX, drag.minLeft as number),
      drag.maxLeft as number,
    );
  };

  const placeDraggedTab = (x: number) => {
    const slot = (tabDrag as TabDrag).slot;
    slot.style.transform = "";
    const home = slot.getBoundingClientRect().left;
    slot.style.transform = "translateX(" + (draggedLeft(x) - home) + "px)";
  };

  /**
   * The place is read against the centres the other tabs had when the drag
   * began: they slide while it runs, and reading them live would make the
   * target flicker between two neighbours.
   */
  const moveTabTo = (x: number) => {
    const drag = tabDrag as TabDrag;
    const left = draggedLeft(x);
    const index = tabPlace(
      drag.centers as number[],
      drag.home as number,
      left,
      left + (drag.width as number),
    );
    const slots = movableSlots();
    if (slots.indexOf(drag.slot) === index) return;
    const others = slots.filter((slot) => {
      return slot !== drag.slot;
    });
    const rects = measureSlots(others);
    if (others[index])
      (tabs as HTMLElement).insertBefore(drag.slot, others[index]);
    else others[others.length - 1].after(drag.slot);
    flipSlots(rects);
  };

  const startTabDrag = () => {
    const drag = tabDrag as TabDrag;
    const slots = movableSlots();
    const first = slots[0].getBoundingClientRect();
    const last = slots[slots.length - 1].getBoundingClientRect();
    const box = drag.slot.getBoundingClientRect();
    drag.home = slots.indexOf(drag.slot);
    drag.width = box.width;
    drag.minLeft = first.left;
    drag.maxLeft = last.right - box.width;
    drag.before = slotDirs();
    drag.centers = slots
      .filter((slot) => {
        return slot !== drag.slot;
      })
      .map((slot) => {
        const at = slot.getBoundingClientRect();
        return at.left + at.width / 2;
      });
    drag.slot.classList.remove("shifting");
    drag.slot.classList.add("dragging");
    (tabs as HTMLElement).classList.add("dragging-on");
  };

  const savePageOrder = async (order: string[], before: string[]) => {
    const previous = pages.list;
    pages.list = order.map((dir) => {
      return previous.find((entry) => {
        return entry.dir === dir;
      });
    }) as typeof previous;
    canvasShared.pages = pages;
    savingTabs = true;
    const failure = await sendPages("PUT", "", { order: order });
    savingTabs = false;
    if (!failure) return;

    pages.list = previous;
    const slots = movableSlots();
    before.forEach((dir) => {
      const slot = slots.find((item) => {
        return item.dataset.pageDir === dir;
      });
      if (slot) (tabs as HTMLElement).insertBefore(slot, addButton);
    });
    if (window.fcDialog) {
      window.fcDialog.open({
        title: "Could not reorder pages",
        text: failure,
        dismissOnly: true,
      });
    }
  };

  const endTabDrag = () => {
    if (!tabDrag) return;
    const ended = tabDrag;
    tabDrag = null;
    if (!ended.moved) return;
    const slot = ended.slot;
    slot.classList.remove("dragging");
    (tabs as HTMLElement).classList.remove("dragging-on");

    /** Home from wherever the pointer left it, rather than blinking back. */
    const was = slot.getBoundingClientRect().left;
    slot.style.transform = "";
    const home = slot.getBoundingClientRect().left;
    slot.style.transform = "translateX(" + (was - home) + "px)";
    requestAnimationFrame(() => {
      slot.classList.add("shifting");
      slot.style.transform = "";
    });

    suppressTabClick = true;
    const order = slotDirs();
    if (order.join("/") !== (ended.before as string[]).join("/")) {
      savePageOrder(order, ended.before as string[]);
    }
  };

  if (tabs) {
    /**
     * The open page's tab is brought into the bar by moving the bar alone:
     * `scrollIntoView` may also scroll the page and its hidden overflow.
     */
    const currentTab = tabs.querySelector('.page-tab[aria-current="page"]');
    const currentSlot = currentTab ? currentTab.closest(".page-slot") : null;
    if (currentSlot) {
      const slotBox = currentSlot.getBoundingClientRect();
      const barBox = tabs.getBoundingClientRect();
      if (slotBox.left < barBox.left) {
        tabs.scrollLeft += slotBox.left - barBox.left;
      } else if (slotBox.right > barBox.right) {
        tabs.scrollLeft += slotBox.right - barBox.right;
      }
    }

    /** A tab is a link, which the browser would otherwise drag by itself. */
    tabs.addEventListener("dragstart", (event) => {
      event.preventDefault();
    });

    tabs.addEventListener("pointerdown", (event) => {
      suppressTabClick = false;
      if (event.button !== 0 || savingTabs) return;
      /** Touch is left to scroll the tabs; a tab is dragged with a pointer. */
      if (event.pointerType === "touch") return;
      const target = event.target as Element;
      if (target.closest("button")) return;
      const slot = target.closest<HTMLElement>(".page-slot");
      if (!slot || slot.dataset.pageDir === "") return;
      if (movableSlots().length < 2) return;
      tabDrag = {
        slot: slot,
        x: event.clientX,
        y: event.clientY,
        grabX: event.clientX - slot.getBoundingClientRect().left,
        moved: false,
      };
    });

    window.addEventListener("pointermove", (event) => {
      if (!tabDrag) return;
      if (!tabDrag.moved) {
        const far =
          Math.abs(event.clientX - tabDrag.x) > TAB_DRAG_THRESHOLD ||
          Math.abs(event.clientY - tabDrag.y) > TAB_DRAG_THRESHOLD;
        if (!far) return;
        tabDrag.moved = true;
        startTabDrag();
      }
      event.preventDefault();
      moveTabTo(event.clientX);
      placeDraggedTab(event.clientX);
    });

    window.addEventListener("pointerup", endTabDrag);
    window.addEventListener("pointercancel", endTabDrag);

    /** The press that ended a drag must not also open the page. */
    tabs.addEventListener(
      "click",
      (event) => {
        if (!suppressTabClick) return;
        suppressTabClick = false;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
  }
};

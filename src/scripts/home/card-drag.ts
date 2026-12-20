import type { HomeState, ProjectItem } from "@/scripts/home/home-context";
import type { Listing } from "@/scripts/home/listing";
import { pageScroller } from "@/scripts/shell/page-scroller";

interface Slot {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Drag {
  card: ProjectItem;
  x: number;
  y: number;
  grabX: number;
  grabY: number;
  moved: boolean;
  /** Set once the card has taken another card's place; until then the drag changed nothing. */
  reordered: boolean;
  list: ProjectItem[];
  slots: Slot[];
  index: number;
}

export const measure = (nodes: HTMLElement[]) => {
  const rects = new Map<HTMLElement, DOMRect>();
  nodes.forEach((node) => {
    rects.set(node, node.getBoundingClientRect());
  });
  return rects;
};

/** Where each card was, played back to where it now is. */
export const flip = (rects: Map<HTMLElement, DOMRect>) => {
  rects.forEach((was, node) => {
    const now = node.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (!dx && !dy) return;
    node.classList.remove("shifting");
    node.style.transform = "translate(" + dx + "px," + dy + "px)";
    requestAnimationFrame(() => {
      node.classList.add("shifting");
      node.style.transform = "";
    });
  });
};

interface CardDragOptions extends Pick<
  Listing,
  "cards" | "byOrder" | "seedOrder" | "applySort" | "adoptUnseen" | "saveOrder"
> {
  list: HTMLElement;
  sort: HTMLSelectElement | null;
  state: HomeState;
  /** Where the open view keeps its sort: the grid and the table keep their own. */
  sortKey: () => string;
}

/**
 * Dragging a card reorders the list. Cards are never reparented - the sort
 * above says why - so a drag only moves a slug inside `customOrder` and
 * every card is placed again by its `order`, with a FLIP pass so the
 * shuffle is seen instead of snapped.
 */
export const initCardDrag = ({
  list,
  sort,
  state,
  sortKey,
  cards,
  byOrder,
  seedOrder,
  applySort,
  adoptUnseen,
  saveOrder,
}: CardDragOptions) => {
  const DRAG_THRESHOLD = 5;
  const scroller = pageScroller();
  let drag: Drag | null = null;
  let suppressClick = false;

  const shown = () => {
    return cards()
      .filter((card) => {
        return !card.hidden;
      })
      .sort(byOrder);
  };

  /**
   * Slots are the places, measured once and in page coordinates. Hit testing
   * against the cards themselves would read them mid-animation, and the drop
   * target would flicker between two neighbours as they slide past.
   */
  const takeSlots = (visible: ProjectItem[]) => {
    return visible.map((card) => {
      const at = card.getBoundingClientRect();
      return {
        left: at.left + scroller.scrollLeft,
        top: at.top + scroller.scrollTop,
        right: at.right + scroller.scrollLeft,
        bottom: at.bottom + scroller.scrollTop,
      };
    });
  };

  const slotUnder = (x: number, y: number) => {
    const px = x + scroller.scrollLeft;
    const py = y + scroller.scrollTop;
    for (let i = 0; i < (drag as Drag).slots.length; i++) {
      const at = (drag as Drag).slots[i];
      if (px >= at.left && px <= at.right && py >= at.top && py <= at.bottom) {
        return i;
      }
    }
    return -1;
  };

  const placeDragged = (x: number, y: number) => {
    const at = (drag as Drag).slots[(drag as Drag).index];
    if (!at) return;
    const dx = x - (at.left - scroller.scrollLeft) - (drag as Drag).grabX;
    const dy = y - (at.top - scroller.scrollTop) - (drag as Drag).grabY;
    (drag as Drag).card.style.transform =
      "translate(" + dx + "px," + dy + "px)";
  };

  /**
   * Only the cards on screen are reshuffled. A project the search is hiding
   * keeps the place it had, so clearing the search does not scramble it.
   */
  const rebuildOrder = () => {
    const visible = (drag as Drag).list.map((card) => {
      return card.dataset.slug;
    });
    let at = 0;
    state.customOrder = state.customOrder.map((slug) => {
      return visible.indexOf(slug) === -1 ? slug : visible[at++];
    });
  };

  /**
   * The custom order is chosen only when a card really changes place: a click
   * whose pointer slips a few pixels, which a touchpad does easily, must leave
   * the sort as it was.
   */
  const chooseCustomOrder = () => {
    if (sort && sort.value !== "custom") {
      seedOrder();
      sort.value = "custom";
      try {
        localStorage.setItem(sortKey(), "custom");
      } catch (error) {
        console.error(error);
      }
      applySort("custom");
      document.dispatchEvent(new CustomEvent("firecanvas:sort-shown"));
    } else if (state.customOrder.length === 0) {
      seedOrder();
    }
    /** A project the saved order predates still has to be spliceable. */
    adoptUnseen();
  };

  const moveTo = (index: number) => {
    const current = drag as Drag;
    if (index < 0 || index === current.index) return;
    if (!current.reordered) {
      current.reordered = true;
      chooseCustomOrder();
    }
    const rects = measure(
      current.list.filter((card) => {
        return card !== current.card;
      }),
    );
    current.list.splice(index, 0, current.list.splice(current.index, 1)[0]);
    current.index = index;
    rebuildOrder();
    applySort("custom");
    flip(rects);
  };

  /** The card is lifted; the order the list shows is the one it moves within. */
  const startDrag = () => {
    const current = drag as Drag;
    current.list = shown();
    current.slots = takeSlots(current.list);
    current.index = current.list.indexOf(current.card);
    current.card.classList.remove("shifting");
    current.card.classList.add("dragging");
    list.classList.add("dragging-on");
  };

  const endDrag = () => {
    if (!drag) return;
    const card = drag.card;
    const slot = drag.moved ? drag.slots[drag.index] : null;
    const reordered = drag.reordered;
    drag = null;
    card.classList.remove("dragging");
    list.classList.remove("dragging-on");
    if (!slot) return;

    /** Home from wherever the pointer left it, rather than blinking back. */
    const was = card.getBoundingClientRect();
    card.classList.remove("shifting");
    card.style.transform =
      "translate(" +
      (was.left - (slot.left - scroller.scrollLeft)) +
      "px," +
      (was.top - (slot.top - scroller.scrollTop)) +
      "px)";
    requestAnimationFrame(() => {
      card.classList.add("shifting");
      card.style.transform = "";
    });

    /** A card put back where it was is a click that slipped, and the click opens it. */
    if (!reordered) return;
    saveOrder();
    suppressClick = true;
  };

  /**
   * Every card is covered by its own link, and a link is something the
   * browser drags by itself. Left alone it takes the gesture over and no
   * pointer move ever arrives here.
   */
  list.addEventListener("dragstart", (event) => {
    event.preventDefault();
  });

  list.addEventListener("pointerdown", (event) => {
    /** Left over from a drag whose release never became a click, it would eat the next one. */
    suppressClick = false;
    if (event.button !== 0) return;
    /** Touch is left to scroll the page; a card is dragged with a pointer. */
    if (event.pointerType === "touch") return;
    const target = event.target as Element;
    if (target.closest("button, [popover]")) return;
    const card = target.closest<ProjectItem>(".project");
    if (!card) return;
    const at = card.getBoundingClientRect();
    drag = {
      card: card,
      x: event.clientX,
      y: event.clientY,
      grabX: event.clientX - at.left,
      grabY: event.clientY - at.top,
      moved: false,
      reordered: false,
      list: [],
      slots: [],
      index: -1,
    };
  });

  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (!drag.moved) {
      const far =
        Math.abs(event.clientX - drag.x) > DRAG_THRESHOLD ||
        Math.abs(event.clientY - drag.y) > DRAG_THRESHOLD;
      if (!far) return;
      drag.moved = true;
      startDrag();
    }
    event.preventDefault();
    moveTo(slotUnder(event.clientX, event.clientY));
    placeDragged(event.clientX, event.clientY);
  });

  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  /** The press that ended a drag must not also open the project. */
  list.addEventListener(
    "click",
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
};

import {
  armDragOrder,
  endDragOrder,
  followDragOrder,
  order,
} from "@/scripts/canvas/order";

const EDGE_ZONE = 40;
const EDGE_SPEED = 8;

/**
 * Dragging a tab is the canvas reorder, so the ghost, the shared order and its
 * save are the canvas's own. Touch is left to scroll the list, as on the page
 * tabs; the Move arrows in the menu stay as the way to reorder there.
 *
 * The tab holds the pointer until a drag starts, so a plain click still lands
 * on it. The sidebar takes over from there: a tab moving in the DOM would lose
 * the capture, and without one the variant's frame would swallow the pointer.
 */
export const initTabDrag = (sidebar: HTMLElement) => {
  let at: { x: number; y: number } | null = null;
  let frame = 0;
  let suppressClick = false;

  const edgeStep = (position: number, start: number, end: number) => {
    if (position < start + EDGE_ZONE) return -EDGE_SPEED;
    if (position > end - EDGE_ZONE) return EDGE_SPEED;
    return 0;
  };

  /** Held at an edge, the list keeps moving, so the far tabs can be reached. */
  const scrollAtEdge = () => {
    if (!at) return;
    const box = sidebar.getBoundingClientRect();
    const across = sidebar.scrollWidth > sidebar.clientWidth;
    const step = across
      ? edgeStep(at.x, box.left, box.right)
      : edgeStep(at.y, box.top, box.bottom);
    if (step !== 0) {
      sidebar.scrollBy(across ? step : 0, across ? 0 : step);
      followDragOrder(at.x, at.y);
    }
    frame = requestAnimationFrame(scrollAtEdge);
  };

  const endDrag = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    at = null;
    if (endDragOrder()) suppressClick = true;
  };

  sidebar.addEventListener("pointerdown", (event) => {
    suppressClick = false;
    if (event.button !== 0 || event.pointerType === "touch") return;
    if (order.length < 2) return;
    const tab = (event.target as Element).closest<HTMLElement>(".single-tab");
    if (!tab) return;
    armDragOrder(sidebar, ".single-tab", tab, event.clientX, event.clientY);
    tab.setPointerCapture(event.pointerId);
  });

  sidebar.addEventListener("pointermove", (event) => {
    if (!followDragOrder(event.clientX, event.clientY)) return;
    at = { x: event.clientX, y: event.clientY };
    if (frame !== 0) return;
    sidebar.setPointerCapture(event.pointerId);
    frame = requestAnimationFrame(scrollAtEdge);
  });

  sidebar.addEventListener("pointerup", endDrag);
  sidebar.addEventListener("pointercancel", endDrag);

  /** The press that ended a drag must not also pick the variant. */
  sidebar.addEventListener(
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

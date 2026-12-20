const INTERACTIVE = "button, a, input, select, textarea, label";
const KEEP_VISIBLE = 64;
const DRAG_THRESHOLD = 3;
const PLACED = ["margin", "inset", "left", "top"];

/**
 * A dialog moves by its header. It is placed with top and left rather than a
 * transform: a transform would turn the dialog into the containing block of
 * anything fixed inside it, such as the design system's full-screen view.
 * Touch is left out, as with the other drags in the app.
 */
export const initModalDrag = (dialog: HTMLDialogElement) => {
  const head = dialog.querySelector<HTMLElement>(".fc-modal-head");
  if (!head) return;

  let start: { x: number; y: number; left: number; top: number } | null = null;
  let moved = false;

  /** The header always stays on screen, so the dialog can be taken back. */
  const place = (left: number, top: number) => {
    const minLeft = KEEP_VISIBLE - dialog.offsetWidth;
    const maxLeft = window.innerWidth - KEEP_VISIBLE;
    const maxTop = Math.max(window.innerHeight - head.offsetHeight, 0);
    dialog.style.setProperty("margin", "0");
    dialog.style.setProperty("inset", "auto");
    dialog.style.setProperty(
      "left",
      `${Math.min(Math.max(left, minLeft), maxLeft)}px`,
    );
    dialog.style.setProperty("top", `${Math.min(Math.max(top, 0), maxTop)}px`);
  };

  const endDrag = () => {
    start = null;
    delete head.dataset.dragging;
  };

  head.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    if ((event.target as Element).closest(INTERACTIVE)) return;
    const box = dialog.getBoundingClientRect();
    if (box.width >= document.documentElement.clientWidth) return;
    start = {
      x: event.clientX,
      y: event.clientY,
      left: box.left,
      top: box.top,
    };
    head.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  head.addEventListener("pointermove", (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    moved = true;
    head.dataset.dragging = "";
    place(start.left + dx, start.top + dy);
  });

  head.addEventListener("pointerup", endDrag);
  head.addEventListener("pointercancel", endDrag);
  head.addEventListener("lostpointercapture", endDrag);

  /** The press that ended a drag must not also close or pick anything. */
  dialog.addEventListener(
    "pointerdown",
    () => {
      moved = false;
    },
    true,
  );
  dialog.addEventListener(
    "click",
    (event) => {
      if (!moved) return;
      moved = false;
      event.stopImmediatePropagation();
    },
    true,
  );

  /** Every opening starts centred again. */
  dialog.addEventListener("close", () => {
    endDrag();
    PLACED.forEach((property) => dialog.style.removeProperty(property));
  });
};

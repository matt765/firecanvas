const SCROLL_KEY = "shellScroll";

/**
 * The page scrolls in the box below the navbar where a scrollbar takes room
 * (Shell.astro), and as the document everywhere else.
 */
export const pageScroller = (): Element => {
  const box = document.querySelector(".shell-scroll");
  if (box && getComputedStyle(box).overflowY !== "visible") return box;
  return document.scrollingElement || document.documentElement;
};

export const onPageScroll = (listener: () => void) => {
  const scroller = pageScroller();
  const target = scroller === document.scrollingElement ? window : scroller;
  target.addEventListener("scroll", listener, { passive: true });
};

const SCROLL_KEYS = [
  " ",
  "ArrowDown",
  "ArrowUp",
  "End",
  "Home",
  "PageDown",
  "PageUp",
];

/**
 * Keys scroll the focused element's scroller, and with nothing focused that
 * is the document, which never moves here. The box takes the focus first,
 * without scrolling, so the same key press scrolls it.
 */
export const initKeyboardScroll = () => {
  const scroller = pageScroller();
  if (scroller === document.scrollingElement) return;
  const box = scroller as HTMLElement;
  box.tabIndex = -1;

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (SCROLL_KEYS.indexOf(event.key) === -1) return;
      if (document.activeElement !== document.body) return;
      box.focus({ preventScroll: true });
    },
    true,
  );
};

/**
 * A browser brings back only the document's own scroll on the way back, so
 * the box's offset is kept in the history entry and set again from there.
 */
export const initScrollRestore = () => {
  const scroller = pageScroller();
  if (scroller === document.scrollingElement) return;

  window.addEventListener("pagehide", () => {
    try {
      history.replaceState(
        { ...history.state, [SCROLL_KEY]: scroller.scrollTop },
        "",
      );
    } catch (error) {
      console.error(error);
    }
  });

  const top = Number((history.state || {})[SCROLL_KEY]) || 0;
  if (!top) return;
  const restore = () => {
    requestAnimationFrame(() => {
      scroller.scrollTop = top;
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", restore, { once: true });
  } else {
    restore();
  }
};

/** A frame that never fires `load` is shown anyway after this long. */
const SWAP_LIMIT_MS = 2500;
/** The same for a frame waited on by an event, whose sender has its own limit. */
const EVENT_LIMIT_MS = 6000;
/** Matches the frames' own fade, so the old page goes once the new one is in. */
const FADE_MS = 180;

/**
 * Loads `next` over `current` and only then lets `current` go, so a variant
 * drawn again - at a new width, or because its file changed - keeps showing
 * its old page instead of an empty card while the new one loads.
 *
 * `next` sits over the old frame, hidden, until it has loaded; `reveal` then
 * fades it in, and once the fade is over the old frame is removed and `done`
 * runs. A newer swap of the same frame replaces one still under way. With
 * `readyEvent`, the new page is shown when `next` dispatches that event rather
 * than on `load`.
 */
export const swapWhenLoaded = (
  current: HTMLIFrameElement,
  next: HTMLIFrameElement,
  reveal: (frame: HTMLIFrameElement) => void,
  done: (frame: HTMLIFrameElement) => void,
  readyEvent?: string,
) => {
  current.parentElement
    ?.querySelectorAll<HTMLIFrameElement>("iframe[data-incoming]")
    .forEach((frame) => {
      if (frame !== current) frame.remove();
    });
  next.dataset.incoming = "";
  current.after(next);

  let shown = false;
  const show = () => {
    if (shown || !next.isConnected) return;
    shown = true;
    reveal(next);
    setTimeout(() => {
      if (!next.isConnected) return;
      current.remove();
      delete next.dataset.incoming;
      done(next);
    }, FADE_MS);
  };
  if (readyEvent) {
    next.addEventListener(readyEvent, show);
    setTimeout(show, EVENT_LIMIT_MS);
    return;
  }
  /** One frame after `load`, so the page has been painted before it is shown. */
  next.addEventListener("load", () => {
    requestAnimationFrame(show);
  });
  setTimeout(show, SWAP_LIMIT_MS);
};

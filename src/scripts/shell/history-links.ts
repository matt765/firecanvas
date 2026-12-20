const BACK_FALLBACK_MS = 1000;

/**
 * A link back to the page we arrived from goes through history instead of
 * a fresh navigation, so the browser can restore it from the back/forward
 * cache - the project list then comes back with its previews already
 * rendered, rather than rebuilding fifteen iframes.
 */
export const initHistoryLinks = () => {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const link = (event.target as Element).closest("a");
    if (!link || link.target || link.hasAttribute("download")) return;
    if (link.getAttribute("href")?.startsWith("#")) return;

    let target;
    let from;
    try {
      target = new URL(link.href, location.href);
      from = new URL(document.referrer);
    } catch {
      return;
    }

    if (target.origin !== location.origin) return;
    if (from.origin !== location.origin) return;
    if (from.pathname !== target.pathname) return;
    if (from.search !== target.search) return;
    if (history.length <= 1) return;

    event.preventDefault();
    /**
     * Neither the referrer nor history.length says what sits right before
     * this entry, so a step back that leaves the page in place falls back to
     * the link itself. A step back that has started is never doubled: the
     * previous page may have to come from a slow server, and a second
     * navigation fired meanwhile raced it. `beforeunload` marks the start,
     * `pagehide` the way out (and a page restored from the back/forward
     * cache must not run the timer on its return).
     */
    const href = target.href;
    const fallback = setTimeout(() => {
      location.assign(href);
    }, BACK_FALLBACK_MS);
    const started = () => {
      clearTimeout(fallback);
    };
    window.addEventListener("beforeunload", started, { once: true });
    window.addEventListener("pagehide", started, { once: true });
    history.back();
  });
};

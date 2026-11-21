/**
 * A 393px phone mockup and a 1440px page cannot share one scale factor, so
 * each preview is scaled by its own variant width against the card.
 */
/** How much of the card's height one screen of a narrow variant takes. */
const NARROW_FIT = 0.9;

export const createThumbFrames = (list: HTMLElement) => {
  const fitThumb = (thumb: HTMLElement) => {
    const frame = thumb.querySelector("iframe");
    if (!frame) return;
    const width = Number(thumb.dataset.width) || 1440;
    const box = thumb.clientWidth;
    if (!box || !width) return;

    /**
     * A screen rather than a page: shown whole and centred, with the card
     * showing through around it. Scaling it to the card's width the way a
     * page is scaled would crop a phone down to its top quarter, stretched
     * end to end, which reads as a broken website rather than a phone.
     */
    if (thumb.dataset.narrow !== undefined) {
      const tall = Number(thumb.dataset.height) || 852;
      const fit = (thumb.clientHeight * NARROW_FIT) / tall;
      thumb.style.setProperty("--thumb-scale", String(fit));
      frame.style.width = width + "px";
      frame.style.height = tall + "px";
      frame.style.left = Math.round((box - width * fit) / 2) + "px";
      frame.style.top =
        Math.round((thumb.clientHeight - tall * fit) / 2) + "px";
      frame.style.transform = "scale(" + fit + ")";
      return;
    }

    const scale = box / width;
    thumb.style.setProperty("--thumb-scale", String(scale));
    frame.style.width = width + "px";
    frame.style.height = Math.round(thumb.clientHeight / scale) + "px";
    frame.style.transform = "scale(" + scale + ")";
  };

  const fitThumbs = () => {
    if (list.dataset.view !== "grid") return;
    list.querySelectorAll<HTMLElement>(".thumb").forEach(fitThumb);
  };

  const sizes =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver((entries) => {
          entries.forEach((entry) => {
            fitThumb(entry.target as HTMLElement);
          });
        })
      : null;
  if (sizes) {
    list.querySelectorAll(".thumb").forEach((thumb) => {
      sizes.observe(thumb);
    });
  }

  /**
   * The frame may already be loaded by the time this runs (a cached revisit),
   * so a timer backs up the load event rather than risking a preview that
   * never appears.
   *
   * Firefox hands a frame whatever address the frame in its position held
   * before a reload or a return, ignoring `src` and `name` alike, so once the
   * cards move a tile can show another project's mockup. The frame is
   * same-origin, so its address is checked and put right before it is shown;
   * `replace` keeps the fix out of the back button's history.
   */
  const watchFrame = (frame: HTMLIFrameElement) => {
    const thumb = frame.closest<HTMLElement>(".thumb");
    const source = thumb ? thumb.dataset.variant : "";
    const wanted = source ? new URL(source, location.href).href : "";
    /** Once only: an address that never matches must not reload forever. */
    let corrected = false;
    const reveal = (fromTimer: boolean) => {
      let actual = "";
      try {
        actual = frame.contentWindow ? frame.contentWindow.location.href : "";
      } catch (error) {
        console.error(error);
      }
      const wrong =
        wanted && actual && actual !== "about:blank" && actual !== wanted;
      if (wrong && !corrected) {
        corrected = true;
        delete frame.dataset.loaded;
        (frame.contentWindow as Window).location.replace(wanted);
        return;
      }
      /** The corrected document reports itself with its own load event. */
      if (wrong && fromTimer) return;
      /** A frame that has not started yet reports itself the same way. */
      if (fromTimer && actual === "about:blank") return;
      /**
       * A failed frame fires load too, on an error page this document cannot
       * read. Staying unloaded is what lets `retryFrames` find it.
       */
      if (!frame.contentDocument) return;
      frame.dataset.loaded = "true";
    };
    frame.addEventListener("load", () => {
      reveal(false);
    });
    setTimeout(() => {
      reveal(true);
    }, 2500);
  };

  list.querySelectorAll<HTMLIFrameElement>(".thumb iframe").forEach(watchFrame);

  /** The listeners from `watchFrame` stay on the frame and see this load too. */
  const retryFrames = () => {
    list
      .querySelectorAll<HTMLIFrameElement>(".thumb iframe:not([data-loaded])")
      .forEach((frame) => {
        const source = frame.closest<HTMLElement>(".thumb")?.dataset.variant;
        if (source) frame.src = source;
      });
  };

  /**
   * A snapshot that could not be taken leaves the card without a picture, so
   * the variant itself steps back in.
   */
  const watchImage = (image: HTMLImageElement) => {
    const fallBack = () => {
      const thumb = image.closest<HTMLElement>(".thumb");
      const source = thumb ? thumb.dataset.variant : "";
      if (!thumb || !source) return;

      const frame = document.createElement("iframe");
      /** Astro scopes its styles to an attribute only template elements carry. */
      thumb.getAttributeNames().forEach((name) => {
        if (name.indexOf("data-astro-cid-") === 0) frame.setAttribute(name, "");
      });
      frame.src = source;
      frame.name = source;
      frame.title = "";
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("tabindex", "-1");
      frame.setAttribute("scrolling", "no");
      frame.setAttribute("sandbox", "allow-same-origin");
      image.replaceWith(frame);
      watchFrame(frame);
      fitThumb(thumb);
    };
    /** A picture that failed before this script ran fires no error event. */
    if (image.complete && image.naturalWidth === 0) {
      fallBack();
      return;
    }
    image.addEventListener("error", fallBack);
  };

  list.querySelectorAll<HTMLImageElement>(".thumb img").forEach(watchImage);

  return { fitThumb, fitThumbs, retryFrames, sizes, watchFrame, watchImage };
};

import { snapdom } from "@zumer/snapdom";

/** A card is small, so a soft file is plenty and keeps the write cheap. */
const QUALITY_SCALE = 0.5;

/** A frame smaller than this has not been laid out yet and is worth nothing. */
const MIN_USABLE = 100;

/** The tile crops a strip off the top of the variant at this ratio. */
const TILE_RATIO = 9 / 16;

/** Used to stage a hidden tile when it carries no width of its own. */
const REFERENCE_WIDTH = 1440;
const POLL_MS = 100;

/** How long a frame may sit at about:blank before it is asked again. */
const NUDGE_MS = 1000;

/** How long the typefaces get before the picture is taken without them. */
const FONT_WAIT_MS = 4000;

/** Every note below is for whoever is working on this, and only while they are. */
export const DEV = import.meta.env.DEV;

/**
 * Loaded means the document arrived, brought its images with it, and has
 * something in it to draw.
 *
 * This is the whole guard against saving an empty picture, and it sits on the
 * source rather than on the result. Judging the finished picture instead - by
 * how far its pixels stray from their average - threw away every mockup whose
 * top strip is one flat colour, which is a perfectly ordinary way to open a
 * page and left those projects permanently without a thumbnail.
 */
const settled = (frame: HTMLIFrameElement, address: string): boolean => {
  const doc = frame.contentDocument;
  /**
   * The address too: a frame the browser restored from history can hold
   * another project's mockup until the page puts it right, and a picture
   * taken of that would be filed under this card for good.
   */
  if (
    !doc ||
    doc.readyState !== "complete" ||
    doc.URL !== address ||
    !doc.body ||
    doc.body.children.length === 0
  ) {
    return false;
  }

  /**
   * Asked for separately, because it does not ride on the document being
   * loaded: an image can still be in flight after the load event. One that
   * fails counts as finished, so a broken address cannot hold this open.
   */
  return [...doc.images].every((image) => image.complete);
};

/**
 * Asked rather than listened for. The load event may well have fired before a
 * card's turn came round, and the flag the page keeps for its spinner is set by
 * a timer whether or not the frame ever loaded - photographing on that flag is
 * what produced blank pictures.
 */
const ready = async (
  frame: HTMLIFrameElement,
  address: string,
  limit: number,
  parked: boolean,
): Promise<void> => {
  const started = Date.now();
  const deadline = started + limit;
  let nudged = false;

  while (!settled(frame, address)) {
    if (Date.now() > deadline) {
      throw new Error("the mockup did not finish loading");
    }
    /**
     * A frame held back until it is scrolled to never starts on its own while
     * its tile is hidden, because a hidden tile is never scrolled to. Only
     * those are asked again: a visible frame is already on its way, and asking
     * it again would throw away the loading it had done.
     */
    if (
      parked &&
      !nudged &&
      Date.now() - started > NUDGE_MS &&
      frame.contentDocument?.URL === "about:blank"
    ) {
      nudged = true;
      const source = frame.src;
      frame.src = source;
    }
    await new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
  }

  /**
   * Web fonts come last and come on their own terms: a face is only fetched
   * once there is text to lay it out with, and the load event never waits for
   * it. Drawing first gives a stand-in typeface with different proportions, so
   * the text re-wraps and lands somewhere else than it sits on screen.
   *
   * Waited for, not required. A face that never arrives would otherwise cost
   * the card its picture altogether, and a thumbnail in the wrong typeface
   * beats no thumbnail.
   */
  const fonts = frame.contentDocument?.fonts;
  if (fonts) {
    await Promise.race([
      fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS)),
    ]).catch((error: unknown) => {
      console.error(error);
    });
  }
};

/**
 * A tile the list is not showing has no layout, and neither has the document
 * inside it - which is why nothing could be drawn while the list was in its row
 * view, the state every first visit starts in. It is parked off screen at the
 * size it would have had, drawn, and put back exactly as it was found.
 */
const stage = (card: HTMLElement): boolean => {
  if (window.getComputedStyle(card).display !== "none") return false;

  const width = Number(card.dataset.width) || REFERENCE_WIDTH;
  const height = Number(card.dataset.height) || Math.round(width * TILE_RATIO);
  card.style.setProperty("--draw-w", `${width}px`);
  card.style.setProperty("--draw-h", `${height}px`);
  card.setAttribute("data-drawing", "");
  return true;
};

const unstage = (card: HTMLElement): void => {
  card.removeAttribute("data-drawing");
  card.style.removeProperty("--draw-w");
  card.style.removeProperty("--draw-h");
};

/**
 * The picture is taken of the frame the card already holds, rather than of a
 * copy rendered somewhere else. Rendering the same mockup a second time, beside
 * twenty frames doing the same work, is what made the browser hand one card
 * another's contents - so nothing here is rendered twice.
 */
export const drawThumb = async (
  card: HTMLElement,
  limit: number,
): Promise<Blob> => {
  const frame = card.querySelector("iframe");
  if (!frame) throw new Error("the card has no frame to photograph");

  /** A tile below the fold would otherwise never start loading on its own. */
  frame.loading = "eager";

  const address = new URL(card.dataset.variant ?? "", window.location.href)
    .href;
  const parked = stage(card);
  let restoreScroll: (() => void) | null = null;
  try {
    await ready(frame, address, limit, parked);

    const doc = frame.contentDocument;
    const root = doc?.documentElement;
    if (!doc || !root) throw new Error("the frame could not be read");

    restoreScroll = quietScrollbars(doc);

    /**
     * Said at the one moment that matters: what the mockup had ready when its
     * picture was about to be taken. Text in the wrong face and a gap where a
     * photograph belongs both show up here first.
     */
    if (DEV) {
      const images = [...doc.images];
      const ready = images.filter((i) => i.complete && i.naturalWidth > 0);
      /** These have to be fetched again to be embedded, and may be refused. */
      const foreign = images.filter((i) => {
        try {
          return new URL(i.src, doc.baseURI).origin !== window.location.origin;
        } catch (error) {
          console.error(error);
          return false;
        }
      });
      console.warn(
        `[thumbnails] ${card.dataset.slug}: about to draw - ` +
          `fonts ${doc.fonts?.status ?? "unknown"}, ` +
          `images ${ready.length}/${images.length}` +
          (foreign.length > 0 ? `, ${foreign.length} from elsewhere` : ""),
      );
      /** Named rather than counted: a dead address is worth seeing in full. */
      for (const image of images) {
        if (!image.complete || image.naturalWidth === 0) {
          console.warn(
            `[thumbnails] ${card.dataset.slug}: no picture came back from ${image.src}`,
          );
        }
      }
    }

    const width = frame.offsetWidth;
    const height = frame.offsetHeight;
    if (width < MIN_USABLE || height < MIN_USABLE) {
      throw new Error("the frame has not been laid out");
    }

    const full = await snapdom.toBlob(root, {
      /**
       * The mockup's own backdrop, not a colour of our choosing. A page paints
       * its ground through the body, and the browser lifts that to the window
       * behind it - a rule that no longer applies once the document is drawn as
       * an ordinary element, so the ground has to be handed over explicitly.
       * Assuming white turned every dark mockup into a white rectangle.
       */
      backgroundColor: groundOf(frame),
      /**
       * Only the strip the card shows. A mockup runs to a couple of thousand
       * pixels and the tile crops all but the top of it, so rendering the rest
       * is work thrown away - and the work is what the tiles beside this
       * compete with.
       */
      clip: { x: 0, y: 0, width, height },
      /**
       * Drawn at the frame's real size, every time. Asking the capture for a
       * smaller picture - by rasterising at a lower density or by naming a
       * target width - lays the mockup out in that smaller box, and a mockup
       * asked to fit 720px does what it was written to do: it switches to its
       * narrow layout. A two-column hero stacks, a centred page leaves a margin,
       * a side-by-side image drops below the fold. Shrinking happens afterwards,
       * on the finished picture, where it cannot change anything.
       */
      dpr: 1,
      type: "png",
      /**
       * On by default, and it skips the pauses the capture needs to finish
       * pulling in fonts and images - which is why a picture could come back in
       * a third of a second wearing a stand-in typeface and a placeholder where
       * a photograph belongs. Nothing here is in a hurry.
       */
      fast: false,
      /**
       * Deliberately left off. It measures the clone by mounting it in this
       * page - where a viewport is a different height than the frame's - so a
       * hero asked to fill `100vh` was pinned to the wrong height and its
       * contents drifted apart down the card. It was here to keep text from
       * re-wrapping, and that turned out to be the typeface arriving late,
       * which is now waited for at the source.
       */
      reconcile: false,
      /** Set outright: without web fonts text falls back to a system face. */
      embedFonts: true,
      /** Twenty mockups in a row: resources and styles are worked out once. */
      cache: "soft",
      /** Names the resource it could not pull in, rather than leaving a gap. */
      debug: DEV,
    });

    /**
     * The one measurement that says whether the mockup was laid out in the box
     * it was written for. Anything but the frame's own size means the capture
     * used a different viewport, and every mockup that answers to width - a
     * stacked hero, a smaller heading, a column that dropped away - follows
     * from that one number.
     */
    if (DEV) {
      const shot = await createImageBitmap(full);
      const same = shot.width === width && shot.height === height;
      console.warn(
        `[thumbnails] ${card.dataset.slug}: captured ${shot.width}×${shot.height}` +
          (same
            ? " (matches the frame)"
            : ` - the frame is ${width}×${height}`),
      );
      shot.close();
    }

    return await shrink(full, Math.round(width * QUALITY_SCALE));
  } finally {
    restoreScroll?.();
    if (parked) unstage(card);
  }
};

/**
 * Silences the root's own scrollbar for the length of the picture.
 *
 * `overflow-x: hidden` quietly turns the other axis into `auto`, so the root
 * becomes something that scrolls. A page hands that scrolling to its window,
 * and the tile's frame has already turned scrollbars off there - but drawn as
 * an ordinary element there is no window to hand it to, so the root keeps the
 * scrolling and paints a bar down the side of the thumbnail.
 *
 * The tile never scrolls, so nothing on screen changes while this is set.
 */
const quietScrollbars = (doc: Document): (() => void) => {
  /**
   * Both, because either can carry it and a page usually splits the two: the
   * root sets it in a stylesheet, the body picks up a utility class saying the
   * same thing. Silencing only one leaves the other still drawing its bar.
   */
  const targets = [doc.documentElement, doc.body].filter(Boolean);
  const was = targets.map((element) => element.style.overflow);

  for (const element of targets) element.style.overflow = "hidden";
  return () => {
    targets.forEach((element, index) => {
      element.style.overflow = was[index];
    });
  };
};

/**
 * Redraws the finished picture smaller. The card shows it a fifth of this wide,
 * so the pixels are wasted otherwise - and doing it here, rather than asking for
 * a smaller capture, keeps the mockup's own layout out of it.
 *
 * The original is handed back if anything goes wrong: a heavy thumbnail is a
 * far smaller problem than none.
 */
const shrink = async (picture: Blob, width: number): Promise<Blob> => {
  const url = URL.createObjectURL(picture);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("the picture could not be read"));
      image.src = url;
    });
    if (image.naturalWidth <= width) return picture;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round(
      (image.naturalHeight * width) / image.naturalWidth,
    );
    const context = canvas.getContext("2d");
    if (!context) return picture;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const smaller = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    canvas.width = 0;
    canvas.height = 0;
    return smaller ?? picture;
  } catch (error) {
    console.error(error);
    return picture;
  } finally {
    URL.revokeObjectURL(url);
  }
};

/**
 * The colour the mockup actually sits on. The body carries it in nearly every
 * page; the root element is the fallback, and a plain white sheet the last one.
 */
const groundOf = (frame: HTMLIFrameElement): string => {
  const view = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!view || !doc) return "#ffffff";

  for (const element of [doc.body, doc.documentElement]) {
    if (!element) continue;
    const colour = view.getComputedStyle(element).backgroundColor;
    /** Anything see-through leaves the question to the next one down. */
    if (colour && colour !== "transparent" && !colour.includes(", 0)")) {
      return colour;
    }
  }
  return "#ffffff";
};

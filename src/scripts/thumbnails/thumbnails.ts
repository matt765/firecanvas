import {
  resetProgressToast,
  showProgressToast,
} from "@/scripts/common/progress-toast";
import {
  scriptStylesReady,
  styleScriptCovers,
} from "@/scripts/thumbnails/capture-tailwind-styles";
import { takeQuietThumbnails } from "@/scripts/thumbnails/quiet-thumbnails";
import { DEV, drawThumb } from "@/scripts/thumbnails/thumbnail-draw";

/** A frame gets this long to finish, and longer on the second attempt. */
const FIRST_WAIT_MS = 5000;
const RETRY_WAIT_MS = 15000;

interface Pending {
  slug: string;
  variant: string;
  card: HTMLElement;
  /** Drawn without counting in the progress toast. */
  quiet: boolean;
}

/**
 * The variant this address serves, so the server can file the picture by it:
 * everything after `/variant/<slug>/`, which keeps the page folder of a cover
 * that comes from another page.
 */
const variantName = (variantUrl: string): string => {
  try {
    const path = new URL(variantUrl, window.location.origin).pathname;
    return path.split("/").slice(3).map(decodeURIComponent).join("/");
  } catch (error) {
    console.error(error);
    return "";
  }
};

/**
 * A cover styled by a script waits behind the loading state while the external
 * browser draws it, so the picture goes in as soon as it arrives. Built by
 * hand, so the scoped styles' attributes are copied over from the card.
 */
const showPicture = async (
  card: HTMLElement,
  answer: Response,
): Promise<void> => {
  if (!card.hasAttribute("data-styled-by-script")) return;
  const url = URL.createObjectURL(await answer.blob());
  const picture = document.createElement("img");
  card.getAttributeNames().forEach((name) => {
    if (name.startsWith("data-astro-cid-")) picture.setAttribute(name, "");
  });
  picture.alt = "";
  picture.setAttribute("aria-hidden", "true");
  picture.decoding = "sync";
  picture.addEventListener("load", () => URL.revokeObjectURL(url), {
    once: true,
  });
  picture.src = url;
  card.replaceChildren(picture);
};

/**
 * Asks the server for a picture it has not got yet, which is what makes it
 * render one. An ordinary card keeps the frame it is already showing and the
 * file is there for the next visit; a cover styled by a script shows it now.
 */
const order = async (job: Pending): Promise<void> => {
  const answer = await fetch(`/thumb/${encodeURIComponent(job.slug)}.png`, {
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!answer.ok) {
    throw new Error(`the server could not draw it (${answer.status})`);
  }
  await showPicture(job.card, answer);
};

const run = async (
  job: Pending,
  limit: number,
  server: boolean,
): Promise<void> => {
  if (server) return await order(job);

  const file = variantName(job.variant);
  const mtime = new URL(job.variant, window.location.origin).searchParams.get(
    "v",
  );
  /** Drawn before its styles are in, it would be saved as bare HTML. */
  if (job.card.hasAttribute("data-styled-by-script")) {
    await scriptStylesReady(job.card);
  }
  const blob = await drawThumb(job.card, limit);
  /**
   * What was drawn, and at what width. Both can move while a picture is being
   * taken - a variant reordered into the cover, a width picked on the canvas -
   * and a page that loaded before either change would otherwise post a picture
   * of the old state and have it kept as the current one.
   */
  const address =
    `/api/thumb/${encodeURIComponent(job.slug)}` +
    `?width=${encodeURIComponent(job.card.dataset.width ?? "")}` +
    (file ? `&file=${encodeURIComponent(file)}` : "") +
    (mtime ? `&mtime=${encodeURIComponent(mtime)}` : "");
  const saved = await fetch(address, {
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: blob,
    signal: AbortSignal.timeout(10000),
  });
  if (
    !saved.ok &&
    saved.status !== 204 &&
    saved.status !== 404 &&
    saved.status !== 409
  ) {
    throw new Error(`could not save (${saved.status})`);
  }
};

/** A refusal to hand pixels back would fail every card alike, so it stops. */
const fatal = (error: unknown): boolean => {
  return error instanceof Error && error.message.includes("insecure");
};

/**
 * Said out loud while developing, and only then. A card that cannot be drawn
 * changes nothing the reader can see, so there is nothing to report to them -
 * but a silent skip left no way to tell a slow mockup from a broken one, which
 * made every one of these cost an afternoon to work out.
 */
const report = (job: Pending, error: unknown, last: boolean): void => {
  if (!DEV) return;
  const reason = error instanceof Error ? error.message : String(error);
  console.warn(
    `[thumbnails] ${job.slug}: ${reason}${last ? "" : " - trying again later"}`,
  );
};

/** Says how long each picture took, which is the first sign of a skipped wait. */
const timed = async (
  job: Pending,
  limit: number,
  server: boolean,
): Promise<void> => {
  if (!DEV) return await run(job, limit, server);

  const started = Date.now();
  await run(job, limit, server);
  console.warn(`[thumbnails] ${job.slug}: saved in ${Date.now() - started}ms`);
};

/**
 * One at a time: rendering a mockup is the same work as rendering a page, and
 * a list of twenty at once would take the tab down with it. Nothing on the page
 * reports this - the tiles already show their variants and none of them changes
 * when a file lands, so a marker would only unsettle the reader.
 *
 * Whatever fails is tried once more at the end, with a longer wait. The first
 * pass runs while the page is still settling, and there a failure costs
 * milliseconds while a success costs about a second - so without a second pass
 * a cold visit could burn through every tile before any of them was ready, and
 * finish having saved nothing at all.
 */
let draining = false;
const queue: Pending[] = [];
const again: Pending[] = [];

/**
 * Who draws, read per job: picking the external browser in the settings moves
 * the work over while this queue may still be running. Whatever this tab gave
 * up on has lost its `data-needs-thumb`, so it is kept here for that moment.
 */
let serverDraws = false;
const givenUp: Pending[] = [];

/**
 * A browser that hangs costs its whole timeout per card, so a few failures in
 * a row end its turn for this visit and the tab takes over where it can draw.
 */
const SERVER_FAILURE_LIMIT = 3;
let serverFailures = 0;
let serverStopped = false;

const serverInUse = (): boolean => serverDraws && !serverStopped;

/**
 * Every picture being made is counted out loud, whoever draws it. The count
 * covers what has been asked for since the queue last ran dry, so a page
 * turned mid-way adds to the same toast. A single picture is named by its
 * project instead of counted.
 */
const PROGRESS_LABEL = "Generating thumbnails";
const SINGLE_LABEL = "Generating thumbnail";
const progress = { done: 0, total: 0, name: "" };

const projectName = (job: Pending | undefined): string =>
  job?.card
    .closest(".project")
    ?.querySelector(".card-link")
    ?.textContent?.trim() ?? "";

const showProgress = (): void => {
  if (progress.total < 1) return;
  /**
   * Read once: a saved picture can make the list swap the card for a fresh one,
   * and the old card, gone from the page, no longer says which project it was.
   */
  if (progress.total === 1 && !progress.name) {
    const loud = (job: Pending) => !job.quiet;
    progress.name = projectName(queue.find(loud) ?? again.find(loud));
  }
  if (progress.total === 1 && progress.name) {
    showProgressToast(SINGLE_LABEL, `for ${progress.name}`);
    return;
  }
  showProgressToast(
    PROGRESS_LABEL,
    `${Math.min(progress.done + 1, progress.total)}/${progress.total}`,
  );
};

const settled = (job: Pending): void => {
  if (job.quiet) return;
  progress.done += 1;
  showProgress();
};

/**
 * A card the list has hidden - another page, a search miss - has no layout to
 * draw. It is handed back the way the list parks off-page cards, so the list
 * asks for it again once its page is shown.
 */
const deferredWhileHidden = (job: Pending, server: boolean): boolean => {
  if (server || job.card.closest("[hidden]") === null) return false;
  job.card.setAttribute("data-thumb-deferred", "");
  /** Counted again when its page is shown and it is asked for anew. */
  if (!job.quiet) {
    progress.total = Math.max(progress.done, progress.total - 1);
    showProgress();
  }
  return true;
};

/** True when this tab can carry on with the cards the server was drawing. */
const stopServerDrawing = (): boolean => {
  serverStopped = true;
  /** The picture is no longer coming, so these get their styles here. */
  styleScriptCovers();
  const canDraw = drawsWithoutMixing();
  resetProgressToast();
  if (window.fcToast) {
    window.fcToast(
      "The installed browser could not make thumbnails" +
        (canDraw ? ", so this tab draws them instead" : ""),
      "error",
    );
  }
  return canDraw;
};

const drain = async (): Promise<void> => {
  if (draining) return;
  draining = true;
  const started = Date.now();
  let drawn = 0;
  let taken = 0;

  try {
    while (queue.length > 0 || again.length > 0) {
      const retry = queue.length === 0;
      const job = retry ? again.shift() : queue.shift();
      if (!job) break;
      const server = serverInUse();
      /** A tile the list has since replaced with a newer cover. */
      if (!job.card.isConnected) {
        settled(job);
        continue;
      }
      if (!retry) taken += 1;
      if (deferredWhileHidden(job, server)) continue;
      /** A job handed over from this tab reaches the toast only once it is done. */
      if (!progress.name && !job.quiet) progress.name = projectName(job);
      try {
        await timed(job, retry ? RETRY_WAIT_MS : FIRST_WAIT_MS, server);
        drawn += 1;
        if (server) serverFailures = 0;
        settled(job);
      } catch (error) {
        /** The server took over while this tab was still trying this one. */
        if (!server && serverInUse()) {
          queue.push(job);
          continue;
        }
        if (fatal(error)) {
          givenUp.push(job, ...queue, ...again);
          queue.length = 0;
          again.length = 0;
          return;
        }
        if (deferredWhileHidden(job, server)) continue;
        report(job, error, retry);
        if (server && ++serverFailures >= SERVER_FAILURE_LIMIT) {
          if (stopServerDrawing()) {
            queue.push(job);
            continue;
          }
          givenUp.push(job, ...queue, ...again);
          queue.length = 0;
          again.length = 0;
          return;
        }
        if (!retry) {
          again.push(job);
          continue;
        }
        settled(job);
        /** The external browser gave up on it, so its styles come from here. */
        if (server) styleScriptCovers(job.card.parentElement ?? undefined);
        else givenUp.push(job);
      }
    }
    if (DEV) {
      const seconds = Math.round((Date.now() - started) / 100) / 10;
      console.warn(`[thumbnails] done: ${drawn} of ${taken} in ${seconds}s`);
    }
  } finally {
    draining = false;
    progress.done = 0;
    progress.total = 0;
    progress.name = "";
    resetProgressToast();
  }
};

/** Taken on first use, so the mark left before the reload is read once. */
let quietTaken: Set<string> | null = null;
const quietSlugs = (): Set<string> => (quietTaken ??= takeQuietThumbnails());

/** Whatever the reader is actually looking at is drawn first. */
const byDistanceFromView = (cards: HTMLElement[]): HTMLElement[] => {
  const height = window.innerHeight || 900;
  return [...cards].sort((a, b) => {
    const top = (card: HTMLElement) => {
      const box = card.getBoundingClientRect();
      return box.bottom < 0 || box.top > height
        ? Math.abs(box.top) + height
        : Math.abs(box.top);
    };
    return top(a) - top(b);
  });
};

/**
 * Drawing beside a page full of live frames only comes out right on Chromium.
 * Firefox hands one frame another's contents under that load, and Safari
 * refuses to give the pixels back at all, so neither of them draws.
 *
 * Both still serve pictures already on disk - the files belong to the project,
 * not to a browser - so one visit in Chromium fills them in for every browser
 * afterwards.
 *
 * Two locks, because a wrong guess here means a card showing another project's
 * mockup: the brand list exists in Chromium and nowhere else, and the two
 * engines that must never draw are named outright.
 */
const drawsWithoutMixing = (): boolean => {
  const agent = navigator.userAgent;
  if (/firefox|fxios/i.test(agent)) return false;
  if (/safari/i.test(agent) && !/chrome|chromium|crios|edg/i.test(agent)) {
    return false;
  }

  const data = (
    navigator as Navigator & {
      userAgentData?: { brands?: Array<{ brand: string }> };
    }
  ).userAgentData;
  return (data?.brands ?? []).some((entry) => /chromium/i.test(entry.brand));
};

/**
 * Draws what the project list itself says is missing.
 *
 * Starts at once, in whichever view the list happens to be in. Each card waits
 * for its own frame just before its picture is taken, so waiting here for all
 * of them would be waiting twice - and the ones below the fold never load at
 * all until they are reached, so that wait would always run to its limit.
 */
export const startThumbnails = (root: ParentNode = document): void => {
  /**
   * With an external browser configured the page only has to ask for what is
   * missing, and asking is something every browser can do - so the engine gate
   * applies to drawing here, not to ordering a picture from the server.
   */
  const server = root.querySelector(".grid[data-server-thumbs]") !== null;
  /**
   * Before the engine gate: without an external browser, a cover styled by a
   * script needs its styles to be shown at all, whether or not this tab draws.
   */
  if (!server) styleScriptCovers(root);
  if (!server && !drawsWithoutMixing()) return;

  const cards = [
    ...root.querySelectorAll<HTMLElement>(".thumb[data-needs-thumb]"),
  ];

  let added = 0;
  let loud = 0;
  if (server && !serverDraws) {
    queue.push(...givenUp.filter((job) => job.card.isConnected));
    givenUp.length = 0;
    added = queue.length + again.length;
    loud = [...queue, ...again].filter((job) => !job.quiet).length;
    serverStopped = false;
    serverFailures = 0;
  }
  serverDraws = server;

  for (const card of byDistanceFromView(cards)) {
    const slug = card.dataset.slug;
    const variant = card.dataset.variant;
    if (!slug || !variant) continue;
    card.removeAttribute("data-needs-thumb");
    if ([...queue, ...again].some((job) => job.card === card)) continue;
    /**
     * A card on a page not shown is put off by this tab until its page is, and
     * counted then; the external browser draws it now, so it counts now.
     */
    const quiet =
      quietSlugs().has(slug) || (!server && card.closest("[hidden]") !== null);
    queue.push({ slug, variant, card, quiet });
    added += 1;
    if (!quiet) loud += 1;
  }

  if (DEV && added > 0) {
    console.warn(
      `[thumbnails] ${added} missing, drawn by ` +
        (server ? "an external browser" : "this browser"),
    );
  }
  if (loud > 0) {
    progress.total += loud;
    showProgress();
  }
  if (added > 0) void drain();
};

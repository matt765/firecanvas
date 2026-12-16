import { apiFetch } from "@/scripts/common/api";
import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";
import { reloadKeepingPlace } from "@/scripts/common/reload";
import { flip, measure } from "@/scripts/home/card-drag";
import type {
  HomeState,
  ProjectItem,
  ProjectSummary,
} from "@/scripts/home/home-context";
import type { Listing } from "@/scripts/home/listing";
import type { createThumbFrames } from "@/scripts/home/thumb-frames";

type ThumbFrames = ReturnType<typeof createThumbFrames>;

interface LiveUpdatesOptions
  extends
    Pick<
      Listing,
      | "cards"
      | "seedOrder"
      | "saveOrder"
      | "showUpdated"
      | "applySort"
      | "applyFilter"
      | "applyPage"
    >,
    Pick<
      ThumbFrames,
      "fitThumb" | "retryFrames" | "sizes" | "watchFrame" | "watchImage"
    > {
  list: HTMLElement;
  sort: HTMLSelectElement | null;
  state: HomeState;
  placeMenu: (button: Element) => void;
}

export const initLiveUpdates = ({
  list,
  sort,
  state,
  cards,
  seedOrder,
  saveOrder,
  showUpdated,
  applySort,
  applyFilter,
  applyPage,
  fitThumb,
  retryFrames,
  sizes,
  watchFrame,
  watchImage,
  placeMenu,
}: LiveUpdatesOptions) => {
  /**
   * A new project slides in rather than reloading every preview on the page:
   * its card is taken from a fresh render of this page, so the markup and
   * the scoped styles stay the server's.
   */
  const adding = new Set<string>();

  const cardFor = (slug: string) => {
    return list.querySelector<ProjectItem>(
      '.project[data-slug="' + CSS.escape(slug) + '"]',
    );
  };

  const insertCard = (card: ProjectItem) => {
    const mode = sort ? sort.value : "recent";
    const rects = measure(cards());
    if (
      mode === "custom" &&
      state.customOrder.indexOf(card.dataset.slug) === -1
    ) {
      if (state.customOrder.length === 0) seedOrder();
      state.customOrder.unshift(card.dataset.slug);
      saveOrder();
    }

    list.appendChild(card);
    card.querySelectorAll(".card-menu-btn").forEach(placeMenu);
    card
      .querySelectorAll<HTMLIFrameElement>(".thumb iframe")
      .forEach(watchFrame);
    card.querySelectorAll<HTMLElement>(".thumb").forEach((thumb) => {
      if (sizes) sizes.observe(thumb);
      fitThumb(thumb);
    });

    showUpdated();
    applySort(mode);
    applyFilter(card);
    flip(rects);
    card.animate(
      [
        { opacity: 0, transform: "scale(0.96)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 260, easing: "ease-out" },
    );
  };

  const addCard = async (slug: string) => {
    if (adding.has(slug) || cardFor(slug)) return;
    adding.add(slug);
    try {
      const response = await apiFetch("/", { cache: "no-store" });
      const page = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const card = page.querySelector(
        '.project[data-slug="' + CSS.escape(slug) + '"]',
      );
      if (!card) {
        reloadKeepingPlace();
        return;
      }
      if (!cardFor(slug)) {
        insertCard(document.importNode(card, true) as ProjectItem);
      }
    } catch (error) {
      console.error(error);
      reloadKeepingPlace();
    } finally {
      adding.delete(slug);
    }
  };

  document.addEventListener("firecanvas:project-created", (event) => {
    const detail = (event as CustomEvent<{ slug?: string }>).detail;
    if (detail && detail.slug) addCard(detail.slug);
  });

  /**
   * An open EventSource can keep the page out of the back/forward cache, so
   * the stream is dropped when the page is hidden and picked up again if the
   * browser restores it.
   */
  let source: EventSource | null = null;
  let liveLost = false;
  /**
   * Seeded from the cards, not from the first update: a page the back button
   * brings back from the HTTP cache shows the list as it was rendered, and
   * only a comparison with what is on screen can tell it went stale.
   */
  let known: string | null = cards()
    .map((card) => {
      return card.dataset.slug;
    })
    .join(",");

  /**
   * Whether the card shows a different cover than the server now reports:
   * another first variant, a newer file or another width. A page restored
   * from either cache keeps the cards it had, so a renamed or reordered
   * cover would stay on screen until the next reload.
   */
  const coverMoved = (card: ProjectItem, project: ProjectSummary) => {
    const thumb = card.querySelector<HTMLElement>(".thumb");
    if (!thumb) return false;
    const shown = thumb.dataset.variant || "";
    if (!project.firstVariant) return shown !== "";
    const expected =
      "/variant/" +
      project.slug +
      "/" +
      project.firstVariant.split("/").map(encodeURIComponent).join("/") +
      "?v=" +
      project.firstVariantMtime +
      "&vw=" +
      project.firstVariantWidth +
      "&";
    return shown.indexOf(expected) !== 0;
  };

  /** The projects as the stream last reported them. */
  let latest: ProjectSummary[] = [];
  let refreshing = false;
  let refreshAgain = false;

  const swapThumb = (card: ProjectItem, fresh: HTMLElement) => {
    const old = card.querySelector<HTMLElement>(".thumb");
    if (!old) return false;
    if (old.dataset.variant === fresh.dataset.variant) return false;
    if (sizes) sizes.unobserve(old);
    const thumb = document.importNode(fresh, true);
    old.replaceWith(thumb);
    thumb.querySelectorAll("iframe").forEach(watchFrame);
    thumb.querySelectorAll("img").forEach(watchImage);
    if (sizes) sizes.observe(thumb);
    fitThumb(thumb);
    return true;
  };

  /**
   * A card whose cover moved takes its new preview from a fresh render of
   * this page, the way a new card does, and the other cards keep theirs.
   * A change reported while a render is on its way asks for one more.
   */
  const refreshCovers = async () => {
    if (refreshing) {
      refreshAgain = true;
      return;
    }
    refreshing = true;
    try {
      do {
        refreshAgain = false;
        const response = await apiFetch("/", { cache: "no-store" });
        const rendered = new DOMParser().parseFromString(
          await response.text(),
          "text/html",
        );
        let swapped = false;
        let missing = false;
        latest.forEach((project) => {
          const card = cardFor(project.slug);
          if (!card || !coverMoved(card, project)) return;
          const fresh = rendered.querySelector<HTMLElement>(
            '.project[data-slug="' + CSS.escape(project.slug) + '"] .thumb',
          );
          if (!fresh) {
            missing = true;
            return;
          }
          if (swapThumb(card, fresh)) swapped = true;
        });
        if (missing) {
          reloadKeepingPlace();
          return;
        }
        if (swapped) {
          applyPage();
          document.dispatchEvent(new CustomEvent("firecanvas:thumbs-wanted"));
        }
      } while (refreshAgain);
    } catch (error) {
      console.error(error);
      reloadKeepingPlace();
    } finally {
      refreshing = false;
    }
  };

  const disconnect = () => {
    if (!source) return;
    source.close();
    source = null;
  };

  const connect = () => {
    if (source || typeof EventSource === "undefined") return;
    source = new EventSource("/api/watch");
    source.addEventListener("open", () => {
      if (liveLost) retryFrames();
      liveLost = false;
      hideConnectionLost();
    });
    source.addEventListener("error", () => {
      /** The browser only gives up for good on an answer like a 404. */
      if (source && source.readyState === EventSource.CLOSED) {
        disconnect();
        showConnectionLost("Live updates stopped. Reload the page.");
        return;
      }
      if (liveLost) return;
      liveLost = true;
      showConnectionLost("Lost the connection to live updates");
    });

    source.addEventListener("state", (event) => {
      let payload: { projects?: ProjectSummary[] } | null;
      try {
        payload = JSON.parse((event as MessageEvent).data);
      } catch (error) {
        console.error(error);
        return;
      }
      if (!payload || !payload.projects || state.sending) return;
      const projects = payload.projects;

      const slugs = projects.map((project) => {
        return project.slug;
      });
      const signature = slugs.join(",");

      /**
       * Added projects arrive as new cards and a new order is sorted in
       * place; a project that is gone, or a name or layout the card cannot
       * patch, still reloads the page.
       */
      const reordered = known !== null && known !== signature;
      if (reordered) {
        const before = (known as string).split(",");
        const removed = before.some((slug) => {
          return slugs.indexOf(slug) === -1;
        });
        if (removed) {
          reloadKeepingPlace();
          return;
        }
        slugs
          .filter((slug) => {
            return before.indexOf(slug) === -1;
          })
          .forEach(addCard);
      }
      known = signature;

      const unpatchable = projects.some((project) => {
        const was = latest.find((seen) => {
          return seen.slug === project.slug;
        });
        return (
          was !== undefined &&
          (was.name !== project.name || was.layout !== project.layout)
        );
      });
      if (unpatchable) {
        reloadKeepingPlace();
        return;
      }

      latest = projects;
      const moved = projects.some((project) => {
        const card = cardFor(project.slug);
        return card !== null && coverMoved(card, project);
      });
      if (moved) refreshCovers();

      let recounted = false;
      projects.forEach((project) => {
        const card = list.querySelector<ProjectItem>(
          '.project[data-slug="' + CSS.escape(project.slug) + '"]',
        );
        if (!card) return;
        if (
          card.dataset.count !== String(project.variantCount) ||
          card.dataset.pages !== String(project.pageCount)
        ) {
          recounted = true;
        }
        card.dataset.count = String(project.variantCount);
        card.dataset.storedCount = String(project.storedVariantCount);
        card.dataset.updated = project.updatedAt;
        card.dataset.pages = String(project.pageCount);
        /** The table view's cells, which the grid keeps hidden. */
        const cells: [string, string][] = [
          ["variants", String(project.variantCount)],
          ["pages", String(project.pageCount)],
        ];
        cells.forEach(([column, text]) => {
          const cell = card.querySelector(
            '.project-cells [data-col="' + column + '"]',
          );
          if (cell) cell.textContent = text;
        });
        const label = card.querySelector(".count");
        if (label) {
          label.textContent =
            project.variantCount +
            " variant" +
            (project.variantCount === 1 ? "" : "s");
          if (project.pageCount > 1) {
            const dot = document.createElement("span");
            dot.className = "count-dot";
            dot.textContent = " · ";
            label.append(dot, project.pageCount + " pages");
          }
        }
      });
      showUpdated();
      if (reordered || recounted) {
        applySort(sort ? sort.value : "recent");
        applyPage();
      }
    });
  };

  if (!document.hidden) connect();
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) connect();
  });
  /** A hidden tab holds no stream; the first update on return catches it up. */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) disconnect();
    else connect();
  });
};

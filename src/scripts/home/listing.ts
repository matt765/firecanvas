import { type HomeState, type ProjectItem } from "@/scripts/home/home-context";

export const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NUMERIC_FIELDS = ["count", "pages", "device"];

interface ListingOptions {
  list: HTMLElement;
  search: HTMLInputElement | null;
  noMatch: HTMLElement | null;
  state: HomeState;
  ORDER_KEY: string;
}

export const createListing = ({
  list,
  search,
  noMatch,
  state,
  ORDER_KEY,
}: ListingOptions) => {
  const saveOrder = () => {
    try {
      localStorage.setItem(ORDER_KEY, JSON.stringify(state.customOrder));
    } catch (error) {
      console.error(error);
      if (window.fcToast) {
        window.fcToast("The new order was not saved", "error");
      }
    }
  };

  const cards = (): ProjectItem[] => {
    return Array.prototype.slice.call(list.querySelectorAll(".project"));
  };

  const applyFilter = (reveal?: ProjectItem) => {
    const term = (search ? search.value : "").trim().toLowerCase();
    let visible = 0;
    cards().forEach((card) => {
      const hit =
        !term ||
        card.dataset.name.indexOf(term) !== -1 ||
        card.dataset.slug.indexOf(term) !== -1;
      card.toggleAttribute("data-miss", !hit);
      if (hit) visible++;
    });
    if (noMatch) noMatch.hidden = visible > 0;
    applyPage(reveal);
  };

  /**
   * A card off the current page is hidden like a search miss. Its missing
   * picture waits for its page to be shown, since a hidden tile has nothing
   * laid out to draw; `reveal` turns to the page holding that card.
   */
  const applyPage = (reveal?: ProjectItem) => {
    const matches = cards()
      .filter((card) => {
        return !card.hasAttribute("data-miss");
      })
      .sort(byOrder);
    const size = state.paginated ? state.pageSize : Math.max(matches.length, 1);
    const pages = Math.max(1, Math.ceil(matches.length / size));
    const at = reveal ? matches.indexOf(reveal) : -1;
    if (at !== -1) state.page = Math.floor(at / size) + 1;
    state.page = Math.min(Math.max(1, state.page), pages);
    const onPage = matches.slice((state.page - 1) * size, state.page * size);

    let wanted = false;
    cards().forEach((card) => {
      const on = onPage.indexOf(card) !== -1;
      card.hidden = !on;
      const thumb = card.querySelector(".thumb");
      if (!thumb) return;
      if (!on && thumb.hasAttribute("data-needs-thumb")) {
        thumb.removeAttribute("data-needs-thumb");
        thumb.setAttribute("data-thumb-deferred", "");
      } else if (on && thumb.hasAttribute("data-thumb-deferred")) {
        thumb.removeAttribute("data-thumb-deferred");
        thumb.setAttribute("data-needs-thumb", "");
        wanted = true;
      }
    });

    /** Projects can arrive without a reload, so the count follows the cards. */
    const count = document.getElementById("project-count");
    if (count) count.textContent = String(cards().length);

    history.replaceState(
      Object.assign({}, history.state, { projectPage: state.page }),
      "",
    );
    /**
     * Shown even for a single page, so turning pagination on and off in the
     * settings always shows; a search that matches nothing hides it.
     */
    if (window.fcPagination) {
      window.fcPagination.render(
        state.page,
        pages,
        state.paginated && matches.length > 0,
      );
    }
    if (wanted) {
      document.dispatchEvent(new CustomEvent("firecanvas:thumbs-wanted"));
    }
  };

  /**
   * Ordered by style, never by moving the cards. Reparenting a node tears
   * down any frame inside it and starts it again, and doing that to twenty
   * of them at once leaves the browser handing one card another's mockup.
   */
  /** A project the custom order has never seen sits before the ones it has. */
  const customRank = (slug: string) => {
    return state.customOrder.indexOf(slug);
  };

  /** An unreadable date sorts as the oldest instead of breaking the sort. */
  const updatedOf = (card: ProjectItem) => {
    return Date.parse(card.dataset.updated) || 0;
  };

  /** A project without a readable creation date sorts by its last update. */
  const createdOf = (card: ProjectItem) => {
    return Date.parse(card.dataset.created) || updatedOf(card);
  };

  /**
   * Within a day the card says how long ago, past that the date. Worked out
   * here rather than on the server, so a label left open keeps counting.
   */
  const updatedLabel = (at: number) => {
    const ago = Date.now() - at;
    if (ago >= 0 && ago < MINUTE) return "just now";
    if (ago >= 0 && ago < HOUR) return Math.floor(ago / MINUTE) + " min ago";
    if (ago >= 0 && ago < DAY) return Math.floor(ago / HOUR) + "h ago";
    return new Date(at).toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    });
  };

  const showUpdated = () => {
    cards().forEach((card) => {
      const label = card.querySelector<HTMLElement>(".updated");
      const at = updatedOf(card);
      if (!label || !at) return;
      label.textContent = updatedLabel(at);
      label.title = new Date(at).toLocaleString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    });
  };

  /**
   * Projects the saved order has never seen - created while the page was
   * closed, or arriving after a reload - go to the front, newest first.
   */
  const adoptUnseen = () => {
    if (state.customOrder.length === 0) return;
    const unseen = cards()
      .filter((card) => {
        return state.customOrder.indexOf(card.dataset.slug) === -1;
      })
      .sort((a, b) => {
        return updatedOf(a) - updatedOf(b);
      });
    if (unseen.length === 0) return;
    unseen.forEach((card) => {
      state.customOrder.unshift(card.dataset.slug);
    });
    saveOrder();
  };

  /** A table choice, `<field>-<asc|desc>`, sorts by that `data-` field. */
  const byField = (a: ProjectItem, b: ProjectItem, mode: string) => {
    const [field, direction] = mode.split("-");
    const sign = direction === "desc" ? -1 : 1;
    if (field === "created") return sign * (createdOf(a) - createdOf(b));
    if (field === "updated") return sign * (updatedOf(a) - updatedOf(b));
    const x = a.dataset[field] || "";
    const y = b.dataset[field] || "";
    if (NUMERIC_FIELDS.indexOf(field) !== -1) {
      return sign * (Number(x) - Number(y));
    }
    return (
      sign *
      x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" })
    );
  };

  const compareBy = (mode: string, a: ProjectItem, b: ProjectItem) => {
    if (mode === "custom")
      return customRank(a.dataset.slug) - customRank(b.dataset.slug);
    if (mode === "name")
      return a.dataset.name.localeCompare(b.dataset.name, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    if (mode === "variants")
      return Number(b.dataset.count) - Number(a.dataset.count);
    if (mode === "oldest") return createdOf(a) - createdOf(b);
    if (mode.indexOf("-") !== -1) return byField(a, b, mode);
    return updatedOf(b) - updatedOf(a);
  };

  /**
   * A tie goes to the project made first, then to the folder name: neither
   * changes on a rename, so a project keeps its place among its equals
   * instead of jumping to the front of them, as the server's
   * newest-first order would put it. The custom order is left out: it places
   * every project it knows, and the ones it does not yet know keep the
   * server's order, the way `adoptUnseen` will add them.
   */
  const applySort = (mode: string) => {
    cards()
      .sort(
        (a, b) =>
          compareBy(mode, a, b) ||
          (mode === "custom"
            ? 0
            : createdOf(a) - createdOf(b) ||
              a.dataset.slug.localeCompare(b.dataset.slug)),
      )
      .forEach((card, index) => {
        card.style.order = String(index);
      });
  };

  const byOrder = (a: HTMLElement, b: HTMLElement) => {
    return Number(a.style.order || 0) - Number(b.style.order || 0);
  };

  /** Whatever is on screen becomes the order the first drag starts from. */
  const seedOrder = () => {
    state.customOrder = cards()
      .sort(byOrder)
      .map((card) => {
        return card.dataset.slug;
      });
  };

  return {
    saveOrder,
    cards,
    applyFilter,
    applyPage,
    customRank,
    updatedOf,
    showUpdated,
    adoptUnseen,
    applySort,
    byOrder,
    seedOrder,
  };
};

export type Listing = ReturnType<typeof createListing>;

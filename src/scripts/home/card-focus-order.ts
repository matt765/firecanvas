import { revealFocused } from "@/scripts/common/keep-focus-in-view";

/**
 * The cards are ordered by style, never by moving them in the markup (a moved
 * frame reloads), so Tab would follow the markup instead of the screen. Tab
 * and Shift+Tab are steered here to walk the cards in the order they are shown.
 */
export const initCardFocusOrder = (list: HTMLElement) => {
  let keyboard = false;

  /**
   * The ring is on the whole card, so the whole card is brought into view. An
   * open menu is left alone: it is fixed in place, and a page scroll closes it.
   */
  list.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement;
    if (target.closest(".card-menu")) return;
    revealFocused(target, target.closest<HTMLElement>(".card"));
  });

  const shownCards = () =>
    Array.from(list.querySelectorAll<HTMLElement>(".project"))
      .filter((card) => !card.hidden)
      .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0));

  /** A card's own stops; the options menu keeps the browser's own order. */
  const stopsOf = (card: HTMLElement) =>
    Array.from(
      card.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    ).filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.closest(".card-menu") &&
        element.getClientRects().length > 0,
    );

  const shownStops = () => shownCards().flatMap(stopsOf);

  /** Stops in the markup's order, where the browser carries on from. */
  const markupStops = () =>
    Array.from(list.querySelectorAll<HTMLElement>(".project"))
      .filter((card) => !card.hidden)
      .flatMap(stopsOf);

  const openMenuOf = (element: HTMLElement) => {
    const id = element.getAttribute("popovertarget");
    const menu = id ? document.getElementById(id) : null;
    return menu && menu.matches(":popover-open") ? menu : null;
  };

  const menuItems = (menu: HTMLElement) =>
    Array.from(
      menu.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    ).filter((item) => item.getClientRects().length > 0);

  list.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    let current = document.activeElement as HTMLElement | null;
    if (!current) return;

    /** An open menu is walked before the next card, and closed on the way out. */
    const menu = current.closest<HTMLElement>(".card-menu");
    if (menu) {
      const items = menuItems(menu);
      if (event.shiftKey || current !== items[items.length - 1]) return;
      const owner = list.querySelector<HTMLElement>(
        `[popovertarget="${CSS.escape(menu.id)}"]`,
      );
      if (!owner) return;
      menu.hidePopover();
      current = owner;
    } else if (!event.shiftKey) {
      const open = openMenuOf(current);
      const first = open ? menuItems(open)[0] : null;
      if (first) {
        event.preventDefault();
        first.focus();
        return;
      }
    }

    const stops = shownStops();
    const at = stops.indexOf(current);
    if (at === -1) return;
    const next = stops[at + (event.shiftKey ? -1 : 1)];
    if (next) {
      event.preventDefault();
      next.focus();
      return;
    }
    /**
     * Leaving the list: the browser's own Tab carries on from the edge of the
     * markup, so the focus is put there first and the key is left alone.
     */
    const markup = markupStops();
    const edge = event.shiftKey ? markup[0] : markup[markup.length - 1];
    if (edge && edge !== document.activeElement) edge.focus();
  });

  /**
   * A focus a click gives lands where the user pointed, so only a focus that
   * follows the keyboard is steered. Any key counts: a select's open list can
   * take the Tab that leaves it without the page seeing that key.
   */
  document.addEventListener(
    "pointerdown",
    () => {
      keyboard = false;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    () => {
      keyboard = true;
    },
    true,
  );

  /**
   * Arriving from outside, the browser's Tab lands on the first card of the
   * markup, or on the last one going back, wherever that card is shown. Where
   * the focus came from tells the direction, with no key event to rely on:
   * some browsers move the focus outside the key's own dispatch.
   */
  list.addEventListener("focusin", (event) => {
    if (!keyboard) return;
    const from = event.relatedTarget as Node | null;
    if (from && list.contains(from)) return;
    const target = event.target as HTMLElement;
    const card = target.closest<HTMLElement>(".project");
    /** Safari skips links on Tab, so the landing may be either stop of that card. */
    const inMarkup = Array.from(
      list.querySelectorAll<HTMLElement>(".project"),
    ).filter((each) => !each.hidden);
    const firstCard = inMarkup[0];
    const lastCard = inMarkup[inMarkup.length - 1];
    let forward: boolean;
    if (from) {
      forward = !!(
        from.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING
      );
    } else if (card === firstCard) {
      forward = true;
    } else if (card === lastCard) {
      forward = false;
    } else {
      return;
    }
    if (card !== (forward ? firstCard : lastCard)) return;
    const stops = shownStops();
    const wanted = forward ? stops[0] : stops[stops.length - 1];
    if (wanted && wanted !== target) wanted.focus();
  });
};

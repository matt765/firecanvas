import { flip, measure } from "@/scripts/home/card-drag";
import type { HomeState, ProjectItem } from "@/scripts/home/home-context";
import type { Listing } from "@/scripts/home/listing";

interface CardMoveOptions extends Pick<
  Listing,
  | "cards"
  | "byOrder"
  | "seedOrder"
  | "applySort"
  | "applyPage"
  | "adoptUnseen"
  | "saveOrder"
> {
  list: HTMLElement;
  sort: HTMLSelectElement | null;
  state: HomeState;
  /** Where the open view keeps its sort: the grid and the table keep their own. */
  sortKey: () => string;
}

/**
 * The arrows in a card's menu swap it with its neighbour, the way a drag
 * would, so a card can cross to another page. Only cards the search shows
 * count as neighbours.
 */
export const initCardMove = ({
  list,
  sort,
  state,
  sortKey,
  cards,
  byOrder,
  seedOrder,
  applySort,
  applyPage,
  adoptUnseen,
  saveOrder,
}: CardMoveOptions) => {
  const matches = () => {
    return cards()
      .filter((card) => {
        return !card.hasAttribute("data-miss");
      })
      .sort(byOrder);
  };

  const syncSteps = (card: ProjectItem) => {
    const all = matches();
    const at = all.indexOf(card);
    card
      .querySelectorAll<HTMLButtonElement>("[data-card-move]")
      .forEach((button) => {
        const target = at + Number(button.dataset.cardMove);
        button.disabled = at === -1 || target < 0 || target >= all.length;
      });
  };

  const move = (card: ProjectItem, step: number) => {
    if (sort && sort.value !== "custom") {
      seedOrder();
      sort.value = "custom";
      try {
        localStorage.setItem(sortKey(), "custom");
      } catch (error) {
        console.error(error);
      }
      applySort("custom");
      document.dispatchEvent(new CustomEvent("firecanvas:sort-shown"));
    } else if (state.customOrder.length === 0) {
      seedOrder();
    }
    adoptUnseen();

    const all = matches();
    const other = all[all.indexOf(card) + step];
    if (!other) return;
    const from = state.customOrder.indexOf(card.dataset.slug);
    const to = state.customOrder.indexOf(other.dataset.slug);
    if (from === -1 || to === -1) return;
    state.customOrder[from] = other.dataset.slug;
    state.customOrder[to] = card.dataset.slug;

    const rects = measure(
      cards().filter((item) => {
        return !item.hidden;
      }),
    );
    applySort("custom");
    applyPage();
    flip(rects);
    saveOrder();
  };

  /** `beforetoggle` does not bubble, so it is caught on the way down. */
  list.addEventListener(
    "beforetoggle",
    (event) => {
      if ((event as ToggleEvent).newState !== "open") return;
      const card = (event.target as Element).closest<ProjectItem>(".project");
      if (card) syncSteps(card);
    },
    true,
  );

  list.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-card-move]",
    );
    if (!button) return;
    const card = button.closest<ProjectItem>(".project");
    if (!card) return;
    move(card, Number(button.dataset.cardMove));
    const menu = button.closest<HTMLElement>("[popover]");
    if (card.hidden) {
      if (menu) menu.hidePopover();
      return;
    }
    syncSteps(card);
  });
};

import { initCardActions } from "@/scripts/home/card-actions";
import { initCardDrag } from "@/scripts/home/card-drag";
import { initCardFocusOrder } from "@/scripts/home/card-focus-order";
import { createCardMenus } from "@/scripts/home/card-menus";
import { initCardMove } from "@/scripts/home/card-move";
import { initEmptyListLive } from "@/scripts/home/empty-list-live";
import {
  CARDS_PER_ROW,
  defaultRowsFor,
  type HomeState,
  pageSizeFor,
  ROWS_PER_PAGE,
} from "@/scripts/home/home-context";
import { createListing, MINUTE } from "@/scripts/home/listing";
import { initLiveUpdates } from "@/scripts/home/live-updates";
import {
  DEFAULT_SORT,
  sortsFor,
  TABLE_SORT_KEY,
} from "@/scripts/home/project-sorts";
import { initProjectTable } from "@/scripts/home/project-table";
import { createThumbFrames } from "@/scripts/home/thumb-frames";
import { pageScroller } from "@/scripts/shell/page-scroller";
import { settingsDefaults, storedSwitch } from "@/utils/settings-defaults";

export const initHomePage = () => {
  const params = new URLSearchParams(location.search);
  if (params.has("notfound")) {
    params.delete("notfound");
    const query = params.toString();
    history.replaceState(
      history.state,
      "",
      location.pathname + (query ? "?" + query : "") + location.hash,
    );
    document.addEventListener("DOMContentLoaded", () => {
      if (window.fcToast) window.fcToast("Project not found", "error");
    });
  }

  const list = document.getElementById("projects");
  /** The first project has no list to join, so the page is drawn again. */
  if (!list) {
    document.addEventListener("firecanvas:project-created", (event) => {
      event.preventDefault();
      if (window.fcToast) window.fcToast.afterReload("Project created");
      location.reload();
    });
    initEmptyListLive();
    return;
  }

  const search = document.getElementById("search") as HTMLInputElement | null;
  const sort = document.getElementById("sort") as HTMLSelectElement | null;
  const noMatch = document.getElementById("no-match");
  const toggles = document.querySelectorAll<HTMLElement>(".view-toggle button");
  const VIEW_KEY = "firecanvas.projectView";
  const SORT_KEY = "firecanvas.projectSort";
  const ORDER_KEY = "firecanvas.projectOrder";
  const HOME_PAGINATION_KEY = "firecanvas.homePagination";
  const CARDS_PER_ROW_KEY = "firecanvas.projectCardsPerRow";
  const ROWS_PER_PAGE_KEY = "firecanvas.projectRowsPerPage";
  const pager = document.getElementById("pagination");
  const pageSize = document.getElementById(
    "page-size",
  ) as HTMLSelectElement | null;
  /** Rows per page as picked; without a pick the row length decides. */
  let rows: number | null = null;
  const state: HomeState = {
    /**
     * Kept in the history entry rather than the address: the way back from a
     * project only reuses this page when the address is the one it left.
     */
    page: Number((history.state || {}).projectPage) || 1,
    /** Eight rows of four, the default row length; the row view pages alike. */
    pageSize: pageSizeFor(settingsDefaults().homepageCardsPerRow),
    paginated: settingsDefaults().homepagePagination,
    perRow: settingsDefaults().homepageCardsPerRow,
    /** Slugs in the order the user dragged them into, longest-lived first. */
    customOrder: [],
    sending: false,
  };

  try {
    const raw = localStorage.getItem(ORDER_KEY);
    if (raw) state.customOrder = JSON.parse(raw) || [];
  } catch (error) {
    console.error(error);
  }
  if (!Array.isArray(state.customOrder)) state.customOrder = [];
  try {
    const stored = Number(localStorage.getItem(CARDS_PER_ROW_KEY));
    if (CARDS_PER_ROW.indexOf(stored) !== -1) state.perRow = stored;
    const storedRows = Number(localStorage.getItem(ROWS_PER_PAGE_KEY));
    if (ROWS_PER_PAGE.indexOf(storedRows) !== -1) rows = storedRows;
    state.pageSize = pageSizeFor(state.perRow, rows);
    state.paginated = storedSwitch(
      localStorage.getItem(HOME_PAGINATION_KEY),
      settingsDefaults().homepagePagination,
    );
  } catch (error) {
    console.error(error);
  }

  list.dataset.perRow = String(state.perRow);

  /** The choices are rows, named by the cards they hold at this row length. */
  const showPageSizes = () => {
    if (!pageSize) return;
    Array.from(pageSize.options).forEach((option) => {
      option.textContent = Number(option.value) * state.perRow + " per page";
    });
    pageSize.value = String(rows ?? defaultRowsFor(state.perRow));
  };
  showPageSizes();

  const listing = createListing({
    list,
    search,
    noMatch,
    state,
    ORDER_KEY,
  });
  const { applyFilter, applyPage, applySort, showUpdated, adoptUnseen } =
    listing;

  const frames = createThumbFrames(list);
  const { fitThumbs } = frames;

  const { placeMenu } = createCardMenus(list);

  initCardActions({ list, state, ...listing });

  const sortKeyFor = (view: string) =>
    view === "list" ? TABLE_SORT_KEY : SORT_KEY;
  const sortKey = () => sortKeyFor(list.dataset.view as string);

  /** Astro scopes the options' styles to attributes a new option has to carry. */
  const optionScope = sort
    ? Array.from(sort.options[0]?.attributes ?? []).filter(
        (attribute) => attribute.name.indexOf("data-astro-cid-") === 0,
      )
    : [];

  /**
   * The grid and the table offer their own sort choices and remember their
   * own pick, so the select is refilled whenever the view changes.
   */
  const showSorts = (view: string) => {
    if (!sort) return;
    const choices = sortsFor(view);
    if (sort.dataset.sorts !== view) {
      sort.replaceChildren(
        ...choices.map((choice) => {
          const option = new Option(choice.label, choice.value);
          optionScope.forEach((attribute) => {
            option.setAttribute(attribute.name, attribute.value);
          });
          return option;
        }),
      );
      sort.dataset.sorts = view;
    }
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(sortKeyFor(view));
    } catch (error) {
      console.error(error);
    }
    sort.value = choices.some((choice) => choice.value === stored)
      ? (stored as string)
      : DEFAULT_SORT;
    applySort(sort.value);
    document.dispatchEvent(new CustomEvent("firecanvas:sort-shown"));
  };

  const setView = (view: string) => {
    const switched = list.dataset.view !== view;
    list.dataset.view = view;
    const head = document.getElementById("table-head");
    if (head) head.hidden = view !== "list";
    if (switched) {
      showSorts(view);
      state.page = 1;
      applyPage();
    }
    toggles.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        button.dataset.view === view ? "true" : "false",
      );
    });
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch (error) {
      console.error(error);
    }
    document.cookie =
      VIEW_KEY + "=" + view + ";path=/;max-age=31536000;samesite=lax";
    fitThumbs();
  };

  toggles.forEach((button) => {
    button.addEventListener("click", () => {
      setView(button.dataset.view as string);
    });
  });

  if (search) {
    search.addEventListener("input", () => {
      state.page = 1;
      applyFilter();
    });
  }
  if (sort) {
    sort.addEventListener("change", () => {
      state.page = 1;
      applySort(sort.value);
      applyPage();
      try {
        localStorage.setItem(sortKey(), sort.value);
      } catch (error) {
        console.error(error);
      }
    });
  }

  initCardDrag({ list, sort, state, sortKey, ...listing });
  initCardMove({ list, sort, state, sortKey, ...listing });
  initProjectTable(sort);
  initCardFocusOrder(list);

  let storedView = null;
  try {
    storedView = localStorage.getItem(VIEW_KEY);
  } catch (error) {
    console.error(error);
  }
  const firstView =
    list.dataset.view === "list" || storedView === "list" ? "list" : "grid";

  showUpdated();
  setInterval(showUpdated, MINUTE);
  adoptUnseen();
  /** The rendered view first, so the switch below refills the choices only if needed. */
  showSorts(list.dataset.view as string);
  applyPage();

  if (pager) {
    pager.addEventListener("firecanvas:page-select", (event) => {
      state.page = (event as CustomEvent<{ page: number }>).detail.page;
      applyPage();
      pageScroller().scrollTo({ top: 0 });
    });
  }
  document.addEventListener("firecanvas:home-pagination", (event) => {
    const { enabled } = (event as CustomEvent<{ enabled: boolean }>).detail;
    state.paginated = enabled;
    state.page = 1;
    applyPage();
  });
  /** The first card of the page being read stays on the page shown next. */
  const resizePage = (next: number) => {
    state.page = Math.floor(((state.page - 1) * state.pageSize) / next) + 1;
    state.pageSize = next;
  };
  /** Picked in the settings drawer, which also keeps the choice. */
  document.addEventListener("firecanvas:home-cards-per-row", (event) => {
    const next = (event as CustomEvent<{ perRow: number }>).detail.perRow;
    if (CARDS_PER_ROW.indexOf(next) === -1) return;
    state.perRow = next;
    list.dataset.perRow = String(next);
    resizePage(pageSizeFor(next, rows));
    showPageSizes();
    applyPage();
  });
  if (pageSize) {
    pageSize.addEventListener("change", () => {
      const next = Number(pageSize.value);
      if (ROWS_PER_PAGE.indexOf(next) === -1) return;
      rows = next;
      try {
        localStorage.setItem(ROWS_PER_PAGE_KEY, String(next));
      } catch (error) {
        console.error(error);
      }
      resizePage(pageSizeFor(state.perRow, next));
      applyPage();
    });
  }
  setView(firstView);

  initLiveUpdates({ list, sort, state, ...listing, ...frames, placeMenu });
};

import { trackMenu, wireMenu } from "@/scripts/canvas/menus";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import { dropPageKeys } from "@/scripts/canvas/project-keys";
import { apiErrorMessage, apiFetch } from "@/scripts/common/api";
import { trashToast } from "@/scripts/common/trash-path";

const {
  slug,
  page,
  pages: loadedPages,
  pageDir,
  pageVariants,
  trashDir,
} = readProjectData();

export const pages = loadedPages;

/**
 * Pages: the tabs' own menu and the new-page button. Wired here because the
 * tabs show on an empty page and in the single view too, where the canvas
 * script stops before it starts. Every change but a reorder or the switch for
 * the tabs ends in a navigation: the tabs are drawn on the server.
 */
const PAGES_URL = "/api/projects/" + encodeURIComponent(slug) + "/pages";
const MENU_GAP = 6;
const VIEW_MENU_WIDTH = 240;
const PAGE_LIST_WIDTH = 256;

/** A page the list acts on; another page than the open one brings its count and folder. */
type PageTarget = { dir: string; count?: number; path?: string };

const pageHref = (dir: string) => {
  return (
    "/projects/" +
    encodeURIComponent(slug) +
    (dir ? "?page=" + encodeURIComponent(dir) : "")
  );
};

/** Resolves to null on success, or to the text the dialog should show. */
export const sendPages = async (
  method: string,
  query: string,
  body: object | null,
  done?: (response: Response) => Promise<void>,
) => {
  let response;
  try {
    response = await apiFetch(PAGES_URL + query, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    console.error(error);
    return apiErrorMessage(error);
  }
  if (!response.ok) {
    const message = await response.text().catch((error: unknown) => {
      console.error(error);
      return "";
    });
    return message || "Request failed (" + response.status + ")";
  }
  if (done) await done(response);
  return null;
};

/**
 * For a change that ends in a navigation: the live view is held off so its
 * own reload cannot cut in before the message is queued for the next page.
 */
const sendPagesAndLeave = async (
  method: string,
  query: string,
  body: object | null,
  message: string,
  go: (response: Response) => void | Promise<void>,
) => {
  canvasShared.leaving = true;
  const failure = await sendPages(method, query, body, async (response) => {
    if (window.fcToast) window.fcToast.afterReload(message);
    await go(response);
  });
  if (failure) canvasShared.leaving = false;
  return failure;
};

/** Opened by `popovertarget`, so only the box is placed by hand. */
const placeUnder = (
  menu: HTMLElement | null,
  button: HTMLElement | null,
  width = 192,
) => {
  if (!menu || !button) return;
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    const box = button.getBoundingClientRect();
    menu.style.top = box.bottom + MENU_GAP + "px";
    menu.style.left =
      Math.min(
        Math.max(MENU_GAP, box.left),
        document.documentElement.clientWidth - width - MENU_GAP,
      ) + "px";
  });
};

export const addButton = document.getElementById("page-add");

/**
 * Shows or hides the tabs in place and hands the state to the live view, so
 * the switch does not read as a change that needs a reload.
 */
export const applyPagesEnabled = (enabled: boolean) => {
  pages.enabled = enabled;
  canvasShared.pages = pages;
  const tabs = document.querySelector<HTMLElement>(".page-tabs");
  if (tabs) tabs.hidden = !enabled;
  const box = document.getElementById("view-pages") as HTMLInputElement | null;
  if (box) box.checked = enabled;
  trackMenu();
};

export const initPages = () => {
  const pageMenu = document.getElementById("page-menu");
  placeUnder(pageMenu, document.getElementById("page-menu-btn"));
  wireMenu(pageMenu, () => document.getElementById("page-menu-btn"), true);
  const pageList = document.getElementById("page-list-menu");
  const pageListButton = document.getElementById("page-list-btn");
  placeUnder(pageList, pageListButton, PAGE_LIST_WIDTH);
  wireMenu(pageList, () => pageListButton, true);
  wireMenu(
    document.getElementById("single-menu"),
    () => document.getElementById("single-menu-btn"),
    true,
  );

  if (addButton) {
    addButton.addEventListener("click", () => {
      if (!window.fcDialog) return;
      window.fcDialog.open({
        title: "New page",
        label: "Page name",
        maxLength: 64,
        confirmLabel: "Create",
        onConfirm: (value) => {
          return sendPagesAndLeave(
            "POST",
            "",
            { name: value },
            'Page "' + value.trim() + '" added',
            async (response) => {
              const created = await response.json();
              location.href = pageHref(created.dir);
            },
          );
        },
      });
    });
  }

  /** Off, a page other than the root one stops being shown, so the view leaves it. */
  const setEnabled = async (enabled: boolean) => {
    const message = enabled ? "Pages enabled" : "Pages disabled";
    if (page && !enabled) {
      return sendPagesAndLeave("PUT", "", { enabled }, message, () => {
        location.href = pageHref("");
      });
    }
    applyPagesEnabled(enabled);
    const failure = await sendPages("PUT", "", { enabled });
    if (failure) {
      applyPagesEnabled(!enabled);
      return failure;
    }
    if (window.fcToast) window.fcToast(message);
    return null;
  };

  const enabledBox = document.getElementById(
    "view-pages",
  ) as HTMLInputElement | null;
  if (enabledBox) {
    enabledBox.addEventListener("change", async () => {
      const enabled = enabledBox.checked;
      const failure = await setEnabled(enabled);
      if (!failure) return;
      enabledBox.checked = !enabled;
      if (window.fcToast) window.fcToast(failure, "error");
    });
  }

  /** With no variants neither layout's script runs, so the menu is wired here. */
  if (pageVariants === 0) {
    const viewMenu = document.getElementById("view-menu");
    const viewButton = document.getElementById("view-btn");
    placeUnder(viewMenu, viewButton, VIEW_MENU_WIDTH);
    wireMenu(viewMenu, () => viewButton, false);
  }

  /** Reached from the tabs' menu, the list of pages and the actions of an empty page. */
  const runPageAction = (
    action: string | undefined,
    target: PageTarget = { dir: page },
  ) => {
    if (!window.fcDialog) return;
    const dir = target.dir;
    const isOpen = dir === page;
    const current =
      dir === ""
        ? pages.rootName
        : (
            pages.list.find((entry) => {
              return entry.dir === dir;
            }) || { name: dir }
          ).name;
    const query = dir ? "?dir=" + encodeURIComponent(dir) : "";

    if (action === "rename") {
      window.fcDialog.open({
        title: "Rename page",
        text: "Only the tab label changes; the folder on disk keeps its name.",
        label: "Page name",
        value: current,
        maxLength: 64,
        confirmLabel: "Rename",
        onConfirm: (value) => {
          return sendPagesAndLeave(
            "PATCH",
            query,
            { name: value },
            'Renamed page "' + current + '" to "' + value.trim() + '"',
            () => {
              location.reload();
            },
          );
        },
      });
      return;
    }

    if (action === "remove" && dir) {
      const stage = document.getElementById("canvas-stage");
      const singleTabs = document.querySelectorAll(".single-tab").length;
      const count = !isOpen
        ? (target.count ?? 0)
        : stage
          ? stage.querySelectorAll(":scope > .variant").length
          : singleTabs || pageVariants;
      window.fcDialog.open({
        title: "Delete page",
        text:
          "Are you sure you want to delete the page “" +
          current +
          "”? This action will move the entire page folder, with the " +
          count +
          (count === 1 ? " variant" : " variants") +
          " on this page and every other file in it, to the trash folder. To restore it, move it back from there.",
        paths: [
          {
            label: "Current location",
            value: isOpen ? pageDir : (target.path ?? ""),
          },
          { label: "Destination", value: trashDir },
        ],
        confirmLabel: "Delete page",
        danger: true,
        wide: true,
        onConfirm: () => {
          return sendPagesAndLeave(
            "DELETE",
            query,
            null,
            trashToast(current),
            () => {
              dropPageKeys(dir);
              if (isOpen) location.href = pageHref("");
              else location.reload();
            },
          );
        },
      });
    }
  };

  if (pageMenu) {
    pageMenu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-page-action]",
      );
      if (!item) return;
      pageMenu.hidePopover();
      runPageAction(item.dataset.pageAction);
    });
  }

  if (pageList) {
    pageList.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-page-action]",
      );
      if (!item) return;
      pageList.hidePopover();
      runPageAction(item.dataset.pageAction, {
        dir: item.dataset.pageDir ?? page,
        count: Number(item.dataset.pageCount ?? 0),
        path: item.dataset.pagePath,
      });
    });
  }

  document
    .querySelectorAll<HTMLElement>(".hint-actions [data-page-action]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        runPageAction(button.dataset.pageAction);
      });
    });
};

import {
  apiErrorMessage,
  apiFetch,
  LONG_API_TIMEOUT_MS,
} from "@/scripts/common/api";
import { dialogToast } from "@/scripts/dialogs/dialog-status";

interface PageTab {
  dir: string;
  name: string;
  count: number;
}

interface StoredView {
  perRow?: number;
  oneRow?: boolean;
  free?: boolean;
  places?: Record<string, unknown>;
}

/**
 * One dialog per page, whichever project it is opened for: everything that
 * names the project arrives through `open`, so the project list can share it
 * between all of its cards.
 */
export const initShareProjectDialog = () => {
  const dialog = document.getElementById(
    "fc-share",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  const toast = dialogToast(dialog);

  const pathText = document.getElementById("fc-share-path") as HTMLElement;
  const copy = document.getElementById("fc-share-copy") as HTMLElement;
  const close = document.getElementById("fc-share-close") as HTMLElement;
  const canvasButton = document.getElementById(
    "fc-share-canvas",
  ) as HTMLButtonElement;
  const zipButton = document.getElementById(
    "fc-share-zip",
  ) as HTMLButtonElement;
  const error = document.getElementById("fc-share-error") as HTMLElement;
  const nameText = document.getElementById("fc-share-name") as HTMLElement;
  const canvasDetail = document.getElementById(
    "fc-share-canvas-detail",
  ) as HTMLElement;
  const zipDetail = document.getElementById(
    "fc-share-zip-detail",
  ) as HTMLElement;
  const pageRow = document.getElementById("fc-share-page-row") as HTMLElement;
  const pageSelect = document.getElementById(
    "fc-share-page",
  ) as HTMLSelectElement;
  const options = dialog.querySelector(".sp-options") as HTMLElement;

  const CANVAS_TEXT = (canvasDetail.textContent as string)
    .replace(/\s+/g, " ")
    .trim();
  const CANVAS_PAGE_TEXT =
    "The variants of the page picked below as one HTML file, laid out the way the canvas shows them.";
  const ZIP_TEXT = (zipDetail.textContent as string)
    .replace(/\s+/g, " ")
    .trim();
  const zipPagesText = (rootName: string) =>
    "The HTML file of each variant on every page, in one archive: the " +
    rootName +
    " page's at the top, each other page's in a folder of its own. No other files go in.";

  let project: { slug: string; page: string } | null = null;
  let controller: AbortController | null = null;
  let pagesRequest: AbortController | null = null;
  /** Nothing to export: both downloads would only be refused. */
  let empty = false;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined = undefined;

  const stored = (key: string): StoredView | null => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "null");
      return raw && typeof raw === "object" ? raw : null;
    } catch (failure) {
      console.error(failure);
      return null;
    }
  };

  /** The canvas starts an unarranged project from the default in settings. */
  const storedPerRow = () => {
    try {
      const n = Math.trunc(
        Number(localStorage.getItem("firecanvas.defaultPerRow")),
      );
      return n >= 1 ? n : undefined;
    } catch (failure) {
      console.error(failure);
      return undefined;
    }
  };

  /** Fixed height is one setting for the whole project, as on the canvas; 0 is off. */
  const storedFixedHeight = (slug: string) => {
    try {
      if (localStorage.getItem("firecanvas.iframeMode." + slug) !== "fixed") {
        return 0;
      }
      const n = parseInt(
        localStorage.getItem("firecanvas.iframeHeight." + slug) || "2200",
        10,
      );
      return Number.isFinite(n) && n >= 200 ? n : 2200;
    } catch (failure) {
      console.error(failure);
      return 0;
    }
  };

  /** The look picked in settings, read the way the app's shell reads it. */
  const storedAppearance = () => {
    try {
      const theme = localStorage.getItem("firecanvas.theme");
      const pattern = localStorage.getItem("firecanvas.bgPattern");
      return {
        theme: theme === "light" || theme === "system" ? theme : "dark",
        font:
          localStorage.getItem("firecanvas.font") === "alternative"
            ? "alternative"
            : "default",
        pattern: pattern === "grid" || pattern === "none" ? pattern : "default",
      };
    } catch (failure) {
      console.error(failure);
      return {};
    }
  };

  /**
   * The canvas keeps its arrangement per project in this browser. Sending it
   * along makes the export open on what the canvas was showing.
   */
  const canvasView = (slug: string, page: string) => {
    /** A page other than the root keeps its own keys: `<slug>/<page>`. */
    const suffix = page ? "/" + page : "";
    const layout = stored("firecanvas.layout." + slug + suffix);
    /** The settings are shared by every page; older ones still sit in a page's own key. */
    const view: StoredView =
      stored("firecanvas.view." + slug) ||
      layout ||
      stored("firecanvas.layout." + slug) ||
      {};
    let cropScroll = false;
    try {
      cropScroll =
        localStorage.getItem("firecanvas.cropScrollbar." + slug) === "true";
    } catch (failure) {
      console.error(failure);
    }
    return {
      heights: stored("firecanvas.sizes." + slug + suffix) || {},
      perRow: view.perRow || storedPerRow(),
      oneRow: view.oneRow === true,
      free: view.free === true,
      places: (layout && layout.places) || {},
      fixedHeight: storedFixedHeight(slug),
      cropScroll,
      appearance: storedAppearance(),
    };
  };

  const exportUrl = (slug: string, what: string) =>
    "/api/export/" + encodeURIComponent(slug) + "/" + what;

  const saveBlob = (blob: Blob, filename: string) => {
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  };

  /** The canvas waits for the list of pages, so it never exports a page nobody picked. */
  const setBusy = (button: HTMLButtonElement | null) => {
    const busy = button !== null;
    canvasButton.disabled =
      (busy && button !== canvasButton) || pagesRequest !== null || empty;
    zipButton.disabled = (busy && button !== zipButton) || empty;
    [canvasButton, zipButton].forEach((action) => {
      delete action.dataset.busy;
      action.removeAttribute("aria-disabled");
    });
    options.setAttribute("aria-busy", busy ? "true" : "false");
    /** Marked rather than disabled, so the focus it holds stays in the dialog. */
    if (button) {
      button.dataset.busy = "true";
      button.setAttribute("aria-disabled", "true");
    }
  };

  /** Fetched rather than linked, so a failure lands here and not on a blank page. */
  const download = async (
    button: HTMLButtonElement,
    request: (slug: string, signal: AbortSignal) => Promise<Response>,
    filename: string,
  ) => {
    if (!project || controller) return;
    const mine = new AbortController();
    controller = mine;
    error.textContent = "";
    setBusy(button);
    try {
      const response = await request(project.slug, mine.signal);
      if (!response.ok) {
        const reason = await response.text().catch((error: unknown) => {
          console.error(error);
          return "";
        });
        error.textContent =
          reason || "Request failed (" + response.status + ")";
        return;
      }
      const blob = await response.blob();
      if (mine.signal.aborted) return;
      saveBlob(blob, filename);
      toast('Downloaded "' + filename + '"');
    } catch (failure) {
      if (mine.signal.aborted) return;
      console.error(failure);
      error.textContent = apiErrorMessage(failure);
    } finally {
      if (controller === mine) {
        controller = null;
        setBusy(null);
      }
    }
  };

  const resetPages = () => {
    pageRow.hidden = true;
    pageSelect.replaceChildren();
    canvasDetail.textContent = CANVAS_TEXT;
    zipDetail.textContent = ZIP_TEXT;
  };

  const variantLabel = (count: number) =>
    count === 0 ? "no variants" : count + " variant" + (count === 1 ? "" : "s");

  /**
   * A page with no variants stays in the list, greyed out, so it is plain
   * why it cannot be picked. The page opened from wins; otherwise the first
   * one that has variants.
   */
  const fillPages = (tabs: PageTab[]) => {
    if (tabs.length < 2) return;
    zipDetail.textContent = zipPagesText(tabs[0].name);
    const filled = tabs.filter((tab) => tab.count > 0);
    if (filled.length === 0) return;
    pageSelect.replaceChildren(
      ...tabs.map((tab) => {
        const option = document.createElement("option");
        option.value = tab.dir;
        option.textContent = tab.name + " (" + variantLabel(tab.count) + ")";
        option.disabled = tab.count === 0;
        return option;
      }),
    );
    pageSelect.value = filled.some(
      (tab) => tab.dir === (project as { page: string }).page,
    )
      ? (project as { page: string }).page
      : filled[0].dir;
    canvasDetail.textContent = CANVAS_PAGE_TEXT;
    pageRow.hidden = false;
  };

  /** Asked on every opening, so the counts match the disk and not a stale page. */
  const loadPages = async (slug: string) => {
    const mine = new AbortController();
    pagesRequest = mine;
    try {
      const response = await apiFetch(
        "/api/projects/" + encodeURIComponent(slug) + "/pages",
        { signal: mine.signal, cache: "no-store" },
      );
      if (!response.ok) {
        throw new Error("Could not read the pages (" + response.status + ")");
      }
      const data = await response.json();
      if (mine.signal.aborted || !project) return;
      const tabs: PageTab[] = Array.isArray(data.tabs) ? data.tabs : [];
      empty = tabs.length > 0 && tabs.every((tab) => tab.count === 0);
      if (empty && !controller) error.textContent = "Project has no variants";
      fillPages(tabs);
    } catch (failure) {
      if (mine.signal.aborted) return;
      console.error(failure);
      toast("Could not load the pages", "error");
    } finally {
      if (pagesRequest === mine) {
        pagesRequest = null;
        if (!controller) setBusy(null);
      }
    }
  };

  /** The canvas export covers one page, the one picked; the ZIP, every page. */
  canvasButton.addEventListener("click", () => {
    if (!project) return;
    const page = pageRow.hidden ? project.page : pageSelect.value;
    download(
      canvasButton,
      (slug, signal) =>
        apiFetch(
          exportUrl(slug, "canvas") +
            (page ? "?page=" + encodeURIComponent(page) : ""),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(canvasView(slug, page)),
            signal,
          },
          LONG_API_TIMEOUT_MS,
        ),
      project.slug + (page ? "-" + page : "") + "-canvas.html",
    );
  });

  zipButton.addEventListener("click", () => {
    if (!project) return;
    download(
      zipButton,
      (slug, signal) =>
        apiFetch(exportUrl(slug, "zip"), { signal }, LONG_API_TIMEOUT_MS),
      project.slug + ".zip",
    );
  });

  copy.addEventListener("click", async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(copy.dataset.path || "");
      copy.dataset.copied = "";
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        delete copy.dataset.copied;
      }, 1500);
      toast("Path copied");
    } catch (failure) {
      console.error(failure);
      toast("Could not copy the path", "error");
    }
  });

  /** Walking out calls off a download, so nothing is saved after the fact. */
  dialog.addEventListener("close", () => {
    if (controller) controller.abort();
    controller = null;
    if (pagesRequest) pagesRequest.abort();
    pagesRequest = null;
    project = null;
    setBusy(null);
  });

  window.fcShareProject = {
    open: ({ slug, name, path, page }) => {
      if (controller) controller.abort();
      controller = null;
      if (pagesRequest) pagesRequest.abort();
      empty = false;
      project = { slug, page: page || "" };
      nameText.textContent = name || "";
      resetPages();
      loadPages(slug);
      pathText.textContent = path || "";
      copy.dataset.path = path || "";
      copy.hidden = !path || !navigator.clipboard;
      delete copy.dataset.copied;
      error.textContent = "";
      setBusy(null);
      if (!dialog.open) dialog.showModal();
      close.focus();
    },
  };
};

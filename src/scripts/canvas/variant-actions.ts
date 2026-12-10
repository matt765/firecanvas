import { stage } from "@/scripts/canvas/canvas-dom";
import { heights } from "@/scripts/canvas/heights";
import {
  closeVariantMenu,
  menuFile,
  otherPages,
  syncMenuActions,
  variantMenu,
} from "@/scripts/canvas/menus";
import { moveTo, order, saveOrder } from "@/scripts/canvas/order";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import {
  nodeFor,
  saveView,
  scheduleLayout,
  spacing,
  view,
} from "@/scripts/canvas/tile-layout";
import { openViewer } from "@/scripts/canvas/viewer";
import { variantWidth } from "@/scripts/canvas/widths";
import {
  API_TIMEOUT_MS,
  apiErrorMessage,
  apiFetchOnce,
  LONG_API_TIMEOUT_MS,
} from "@/scripts/common/api";
import { trashToast } from "@/scripts/common/trash-path";

const { slug, page, pageDir: diskDir, trashDir } = readProjectData();

/**
 * The canvas keeps itself in step over the folder watcher, so an action
 * only has to touch the file: the variant appears, moves or goes away
 * on the next state the server pushes.
 */
const sendVariant = async (
  file: string,
  init: RequestInit,
  done?: (response: Response) => void | Promise<void>,
  route = "",
) => {
  const url =
    "/api/variants/" +
    encodeURIComponent(slug) +
    route +
    "?file=" +
    encodeURIComponent(file) +
    (page ? "&page=" + encodeURIComponent(page) : "");
  let response;
  try {
    response = await apiFetchOnce(
      url,
      init,
      init.method === "POST" ? LONG_API_TIMEOUT_MS : API_TIMEOUT_MS,
    );
  } catch (error) {
    console.error(error);
    return apiErrorMessage(error);
  }
  if (response.ok) {
    try {
      if (done) await done(response);
    } catch (error) {
      console.error(error);
    }
    return undefined;
  }
  const message = await response.text().catch((error: unknown) => {
    console.error(error);
    return "";
  });
  return message || "Request failed (" + response.status + ")";
};

export const toast = (message: string, tone?: string) => {
  if (window.fcToast) window.fcToast(message, tone);
};

/**
 * What is kept per file name - the place free placement gave it in this
 * browser, and the height the project holds - moves to the new name on a
 * rename and goes on a delete (no `to`), so a later file of either name starts
 * clean. The server moves the project's own copy of the height.
 */
const moveRemembered = (from: string, to?: string) => {
  if (from === to) return;
  if (to) {
    if (view.places[from]) view.places[to] = view.places[from];
    else delete view.places[to];
    if (heights[from]) heights[to] = heights[from];
    else delete heights[to];
  }
  delete view.places[from];
  delete heights[from];
  saveView();
  scheduleLayout();
};

/** In free placement a copy lands just right of its original, else it follows the order. */
const placeCopy = (file: string, copy: string) => {
  const at = view.places[file];
  const node = stage ? nodeFor(file) : null;
  if (view.free && at && node) {
    view.places[copy] = { x: at.x + node.offsetWidth + spacing().gap, y: at.y };
  } else {
    delete view.places[copy];
  }
  saveView();
  scheduleLayout();
};

/** `renamed` hears the new name, for a view that has to follow the file. */
export const renameVariant = (file: string, renamed?: (to: string) => void) => {
  if (!window.fcDialog) return;
  window.fcDialog.open({
    title: "Rename variant",
    label: "File name",
    value: file.replace(/\.html$/i, ""),
    suffix: ".html",
    confirmLabel: "Rename",
    onConfirm: (value) => {
      /** The server would still normalise the name of a file left as it was. */
      if (value === file.replace(/\.html$/i, "")) return null;
      return sendVariant(
        file,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: value }),
        },
        async (response) => {
          const result = await response.json();
          moveRemembered(file, result.file);
          if (renamed) renamed(result.file);
          toast('Renamed "' + file + '" to "' + result.file + '"');
        },
      );
    },
  });
};

export const duplicateVariant = async (file: string) => {
  const failure = await sendVariant(
    file,
    { method: "POST" },
    async (response) => {
      const copy = await response.json();
      placeCopy(file, copy.file);
      toast('Duplicated "' + file + '" as "' + copy.file + '"');
    },
  );
  if (failure && window.fcDialog) {
    window.fcDialog.open({
      title: "Could not duplicate",
      text: failure,
      dismissOnly: true,
    });
  }
};

/** `isLast` is asked on confirming: the folder may have changed behind the dialog. */
export const deleteVariant = (file: string, isLast: () => boolean) => {
  if (!window.fcDialog) return;
  window.fcDialog.open({
    title: "Delete variant",
    text:
      'Are you sure you want to delete "' +
      file +
      '"? This action will move the variant to the trash folder. To restore it, move it back from there.',
    paths: [
      {
        label: "Current location",
        value: diskDir + (diskDir.indexOf("\\") === -1 ? "/" : "\\") + file,
      },
      { label: "Destination", value: trashDir },
    ],
    confirmLabel: "Delete",
    danger: true,
    wide: true,
    onConfirm: async () => {
      /** The last variant leaves for the empty view, which is drawn on the server. */
      const last = isLast();
      if (last) canvasShared.leaving = true;
      const failure = await sendVariant(file, { method: "DELETE" }, () => {
        moveRemembered(file);
        if (!last) {
          toast(trashToast(file));
          return;
        }
        if (window.fcToast) window.fcToast.afterReload(trashToast(file));
        location.reload();
      });
      if (failure) canvasShared.leaving = false;
      return failure;
    },
  });
};

/**
 * The shared dialog has no list to pick from, so with several pages their names
 * are shown and one is typed. `isLast` works as for a delete.
 */
export const moveVariantToPage = (file: string, isLast: () => boolean) => {
  const targets = otherPages();
  if (!window.fcDialog || targets.length === 0) return;

  const move = async (target: { dir: string; name: string }) => {
    const last = isLast();
    if (last) canvasShared.leaving = true;
    const message = 'Moved "' + file + '" to "' + target.name + '"';
    const failure = await sendVariant(
      file,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: target.dir }),
      },
      () => {
        moveRemembered(file);
        if (!last) {
          toast(message);
          return;
        }
        if (window.fcToast) window.fcToast.afterReload(message);
        location.reload();
      },
      "/move",
    );
    if (failure) canvasShared.leaving = false;
    return failure;
  };

  if (targets.length === 1) {
    window.fcDialog.open({
      title: "Move to page",
      text: 'Move "' + file + '" to "' + targets[0].name + '"?',
      confirmLabel: "Move",
      onConfirm: () => move(targets[0]),
    });
    return;
  }

  window.fcDialog.open({
    title: "Move to page",
    text: 'Move "' + file + '" to another page.',
    label: "Page",
    value: targets[0].dir,
    choices: targets.map((target) => {
      return { value: target.dir, label: target.name };
    }),
    confirmLabel: "Move",
    onConfirm: (value) => {
      const found = targets.find((target) => target.dir === value);
      if (found) return move(found);
      return "Choose a page from the list.";
    },
  });
};

/**
 * `host` carries the variant's size data: a tile, or a tab of the single view.
 * The height is the one the size label shows: declared, else measured.
 */
export const exportVariant = (
  file: string,
  host: HTMLElement,
  frame: HTMLIFrameElement | null,
) => {
  if (!window.fcShareVariant) return;
  const sep = diskDir.indexOf("\\") === -1 ? "/" : "\\";
  const declared = parseInt(host.dataset.height || "0", 10);
  const reported = frame ? parseInt(frame.dataset.contentHeight || "0", 10) : 0;
  window.fcShareVariant.open({
    slug: slug,
    file: file,
    path: diskDir ? diskDir + sep + file : "",
    width: variantWidth(host),
    /** A declared height is one screen; the export wants the whole page. */
    height: Math.max(declared || 0, reported || 0),
    screenHeight: Math.round(parseFloat(host.dataset.vh || "0") * 100),
    page: page,
  });
};

export const initVariantActions = () => {
  if (variantMenu) {
    variantMenu.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLElement>(
        "[data-variant-action]",
      );
      if (!button || !menuFile || !window.fcDialog) return;

      const file = menuFile;
      const action = button.dataset.variantAction;

      /**
       * Copying is the one action with nothing to show for itself, so the
       * menu is held open long enough for the button to say it worked.
       * The separator comes from the path the server sent, since the
       * canvas cannot know which platform wrote it.
       */
      if (action === "path") {
        const sep = diskDir.indexOf("\\") === -1 ? "/" : "\\";
        const target = diskDir ? diskDir + sep + file : "";
        if (!target || !navigator.clipboard) return;
        /** Kept from the first click: a second one would otherwise read "Copied". */
        const label = button.dataset.label || button.textContent || "";
        button.dataset.label = label;
        navigator.clipboard
          .writeText(target)
          .then(() => {
            button.textContent = "Copied";
            setTimeout(() => {
              button.textContent = label;
              closeVariantMenu();
            }, 900);
            if (window.fcToast) window.fcToast("Path copied");
          })
          .catch((error) => {
            console.error(error);
            closeVariantMenu();
            if (window.fcToast)
              window.fcToast("Could not copy the path", "error");
          });
        return;
      }

      /** Copied in note-prompt-menu.ts, which closes the menu itself. */
      if (action === "note-prompt") return;

      closeVariantMenu();

      if (action === "rename") {
        renameVariant(file);
        return;
      }

      if (action === "duplicate") {
        duplicateVariant(file);
        return;
      }

      if (action === "move-page") {
        moveVariantToPage(file, () => {
          return stage.querySelectorAll(".variant").length === 1;
        });
        return;
      }

      if (action === "delete") {
        deleteVariant(file, () => {
          return stage.querySelectorAll(".variant").length === 1;
        });
      }
    });
  }

  /**
   * Held apart from the actions above: those all end in a dialog and bail
   * out when there is none, while stepping, the full-size view and the
   * code view have to work without one.
   */
  if (variantMenu) {
    variantMenu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-variant-action]",
      );
      if (!item || !menuFile) return;
      const action = item.dataset.variantAction;
      if (
        action !== "full" &&
        action !== "move" &&
        action !== "code" &&
        action !== "share"
      ) {
        return;
      }

      const file = menuFile;

      if (action === "code") {
        closeVariantMenu();
        if (!window.fcCodeView) return;
        const sep = diskDir.indexOf("\\") === -1 ? "/" : "\\";
        window.fcCodeView.open({
          slug: slug,
          file: file,
          path: diskDir ? diskDir + sep + file : "",
          page: page,
        });
        return;
      }

      if (action === "share") {
        closeVariantMenu();
        const host = nodeFor(file);
        if (host) exportVariant(file, host, host.querySelector("iframe"));
        return;
      }

      if (action === "full") {
        closeVariantMenu();
        const host = nodeFor(file);
        if (!host) return;
        const vw = parseFloat(host.dataset.vw as string);
        openViewer(file, vw ? vw * 100 : 0);
        return;
      }

      if (moveTo(file, order.indexOf(file) + Number(item.dataset.move))) {
        syncMenuActions(file);
        saveOrder();
      }
    });
  }
};

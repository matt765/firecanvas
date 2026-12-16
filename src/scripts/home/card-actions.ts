import {
  API_BUSY_MESSAGE,
  API_TIMEOUT_MS,
  apiErrorMessage,
  apiFetch,
  LONG_API_TIMEOUT_MS,
} from "@/scripts/common/api";
import type { FcDialog } from "@/scripts/common/global-api";
import { reloadKeepingPlace } from "@/scripts/common/reload";
import { trashToast } from "@/scripts/common/trash-path";
import type { HomeState, ProjectItem } from "@/scripts/home/home-context";
import type { Listing } from "@/scripts/home/listing";
import { quietThumbnail } from "@/scripts/thumbnails/quiet-thumbnails";

/**
 * The canvas keeps `firecanvas.<kind>.<slug>`, page keys with `/<page>`
 * after it. A rename carries them to the new slug, a delete (no `to`)
 * drops them, and whatever the target slug held before is cleared first.
 */
const PROJECT_KEY_KINDS = [
  "view",
  "layout",
  "sizes",
  "iframeMode",
  "iframeHeight",
  "cropScrollbar",
];

const moveProjectKeys = (from: string, to?: string) => {
  if (from === to) return;
  try {
    const keys: (string | null)[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      keys.push(localStorage.key(i));
    }
    PROJECT_KEY_KINDS.forEach((kind) => {
      const prefix = "firecanvas." + kind + ".";
      const ownedBy = (key: string, owner: string) =>
        key.indexOf(prefix + owner) === 0 &&
        (key.length === (prefix + owner).length ||
          key.charAt((prefix + owner).length) === "/");
      keys.forEach((key) => {
        if (key && to && ownedBy(key, to)) localStorage.removeItem(key);
      });
      keys.forEach((key) => {
        if (!key || !ownedBy(key, from)) return;
        const value = localStorage.getItem(key);
        if (to && value !== null) {
          localStorage.setItem(
            prefix + to + key.slice((prefix + from).length),
            value,
          );
        }
        localStorage.removeItem(key);
      });
    });
  } catch (error) {
    console.error(error);
  }
};

const projectUrl = (slug: string) => {
  return "/api/projects/" + encodeURIComponent(slug);
};

const toastAfterReload = (message: string) => {
  if (window.fcToast) window.fcToast.afterReload(message);
};

interface CardActionsOptions extends Pick<
  Listing,
  "cards" | "customRank" | "adoptUnseen" | "saveOrder"
> {
  list: HTMLElement;
  state: HomeState;
}

export const initCardActions = ({
  list,
  state,
  cards,
  customRank,
  adoptUnseen,
  saveOrder,
}: CardActionsOptions) => {
  /**
   * Every action rewrites the folder the project lives in, so the page is
   * reloaded rather than patched: the slug in each link, the preview and the
   * variant count all move with it.
   */
  /**
   * The folder is being rewritten, so the watch stream would report it and
   * reload the page before the response had a chance to be handled.
   */
  const send = async (
    url: string,
    init: RequestInit,
    done?: (response: Response) => void | Promise<void>,
  ) => {
    /** Two at once would copy twice, and the first reload loses the second. */
    if (state.sending) return API_BUSY_MESSAGE;
    let response;
    state.sending = true;
    try {
      response = await apiFetch(
        url,
        init,
        init.method === "POST" ? LONG_API_TIMEOUT_MS : API_TIMEOUT_MS,
      );
    } catch (error) {
      console.error(error);
      state.sending = false;
      return apiErrorMessage(error);
    }
    if (response.ok) {
      try {
        if (done) await done(response);
      } catch (error) {
        console.error(error);
      }
      reloadKeepingPlace();
      return undefined;
    }
    state.sending = false;
    const message = await response.text().catch((error: unknown) => {
      console.error(error);
      return "";
    });
    return message || "Request failed (" + response.status + ")";
  };

  /** A project that got a new slug keeps its place in the custom order. */
  const renameInOrder = (from: string, to: string) => {
    const at = state.customOrder.indexOf(from);
    if (at === -1) return;
    state.customOrder[at] = to;
    saveOrder();
  };

  /** A copy sits right after its original in the custom order. */
  const placeAfter = (original: string, added: string) => {
    if (state.customOrder.length === 0) {
      state.customOrder = cards()
        .sort((a, b) => {
          return customRank(a.dataset.slug) - customRank(b.dataset.slug);
        })
        .map((card) => {
          return card.dataset.slug;
        });
    }
    adoptUnseen();
    state.customOrder = state.customOrder.filter((slug) => {
      return slug !== added;
    });
    state.customOrder.splice(state.customOrder.indexOf(original) + 1, 0, added);
    saveOrder();
  };

  list.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-action]",
    );
    if (!button || !window.fcDialog) return;

    const card = button.closest<ProjectItem>(".project");
    if (!card) return;
    const slug = card.dataset.slug;
    const name = button.dataset.projectName || slug;
    const count = Number(card.dataset.count) || 0;
    /** Deleting takes the variants of hidden pages with it, so they are counted too. */
    const storedCount = Number(card.dataset.storedCount) || count;

    const menu = button.closest<HTMLElement>("[popover]");
    const action = button.dataset.action;

    /**
     * Copying is the one action with nothing to show for itself, so the menu
     * is held open long enough for the button to say it worked.
     */
    if (action === "copy-path") {
      const target = card.dataset.path || "";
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
            if (menu) menu.hidePopover();
          }, 900);
          if (window.fcToast) window.fcToast("Path copied");
        })
        .catch((error) => {
          console.error(error);
          if (menu) menu.hidePopover();
          if (window.fcToast)
            window.fcToast("Could not copy the path", "error");
        });
      return;
    }

    if (menu) menu.hidePopover();

    if (action === "share") {
      if (!window.fcShareProject) return;
      window.fcShareProject.open({
        slug: slug,
        name: name,
        path: card.dataset.path || "",
      });
      return;
    }

    if (action === "rename") {
      window.fcDialog.open({
        title: "Rename project",
        text: "The folder on disk and the project's link change with the name.",
        label: "Project name",
        value: name,
        maxLength: 64,
        confirmLabel: "Rename",
        onConfirm: (value) => {
          if (value === name) return undefined;
          return send(
            projectUrl(slug),
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: value }),
            },
            async (response) => {
              const renamed = await response.json();
              renameInOrder(slug, renamed.slug);
              moveProjectKeys(slug, renamed.slug);
              quietThumbnail(renamed.slug);
              toastAfterReload(
                'Renamed "' + name + '" to "' + renamed.name + '"',
              );
            },
          );
        },
      });
      return;
    }

    if (action === "switch-layout") {
      const layout = button.dataset.layout;
      send(
        projectUrl(slug) + "/layout",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ layout: layout }),
        },
        () => {
          toastAfterReload(
            'Switched "' +
              name +
              '" to ' +
              (layout === "single" ? "single view" : "canvas"),
          );
        },
      ).then((failure) => {
        if (failure) {
          (window.fcDialog as FcDialog).open({
            title: "Could not switch the layout",
            text: failure,
            dismissOnly: true,
          });
        }
      });
      return;
    }

    if (action === "duplicate") {
      send(projectUrl(slug), { method: "POST" }, async (response) => {
        const copy = await response.json();
        placeAfter(slug, copy.slug);
        quietThumbnail(copy.slug);
        toastAfterReload('Duplicated "' + name + '" as "' + copy.name + '"');
      }).then((failure) => {
        if (failure) {
          (window.fcDialog as FcDialog).open({
            title: "Could not duplicate",
            text: failure,
            dismissOnly: true,
          });
        }
      });
      return;
    }

    if (action === "delete") {
      window.fcDialog.open({
        title: "Delete project",
        text:
          'Are you sure you want to delete "' +
          name +
          '" and its ' +
          storedCount +
          " variant" +
          (storedCount === 1 ? "" : "s") +
          "? This action will move the entire project to the trash folder. To restore it, move it back from there.",
        paths: [
          { label: "Current location", value: card.dataset.path || "" },
          { label: "Destination", value: list.dataset.trash || "" },
        ],
        confirmLabel: "Delete",
        danger: true,
        wide: true,
        onConfirm: () => {
          return send(projectUrl(slug), { method: "DELETE" }, () => {
            moveProjectKeys(slug);
            toastAfterReload(trashToast(name));
          });
        },
      });
    }
  });
};

import {
  followLayoutChange,
  followPagesChange,
} from "@/scripts/canvas/live-updates";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import { keepOrderPlace, moveProjectKeys } from "@/scripts/canvas/project-keys";
import { apiErrorMessage, apiFetch } from "@/scripts/common/api";
import {
  hideConnectionLost,
  showConnectionLost,
} from "@/scripts/common/connection-status";

const { slug, projectName, page, pageVariants } = readProjectData();

export const initDeleteProject = () => {
  const button = document.getElementById("delete-project");
  if (!button) return;

  button.addEventListener("click", () => {
    if (!window.fcDialog) return;
    window.fcDialog.open({
      title: "Delete project",
      text:
        'Delete "' +
        projectName +
        '" from disk? It has no variants. This cannot be undone.',
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        let response;
        try {
          response = await apiFetch(
            "/api/projects/" + encodeURIComponent(slug),
            {
              method: "DELETE",
            },
          );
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
        moveProjectKeys(slug);
        if (window.fcToast)
          window.fcToast.afterReload('Deleted "' + projectName + '"');
        location.href = "/";
        return undefined;
      },
    });
  });
};

export const initRenameProject = () => {
  const button = document.getElementById("rename-project");
  if (!button) return;

  button.addEventListener("click", () => {
    if (!window.fcDialog) return;
    window.fcDialog.open({
      title: "Rename project",
      text: "The folder on disk and the project's link change with the name.",
      label: "Project name",
      value: projectName,
      maxLength: 64,
      confirmLabel: "Rename",
      onConfirm: async (value) => {
        let response;
        try {
          response = await apiFetch(
            "/api/projects/" + encodeURIComponent(slug),
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: value }),
            },
          );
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
        const renamed = await response.json();
        keepOrderPlace(renamed.slug);
        moveProjectKeys(slug, renamed.slug);
        if (window.fcToast) {
          window.fcToast.afterReload(
            'Renamed "' + projectName + '" to "' + renamed.name + '"',
          );
        }
        location.href = "/projects/" + encodeURIComponent(renamed.slug);
        return undefined;
      },
    });
  });
};

export const initCopyPath = () => {
  const button = document.getElementById("copy-path");
  if (!button || !navigator.clipboard) return;

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.path || "");
      button.dataset.copied = "";
      setTimeout(() => {
        delete button.dataset.copied;
      }, 1500);
      if (window.fcToast) window.fcToast("Path copied");
    } catch (error) {
      console.error(error);
      if (window.fcToast) window.fcToast("Could not copy the path", "error");
    }
  });
};

/**
 * An empty page has no canvas script to follow the folder, so it listens on
 * its own and reloads once the first variant lands.
 */
export const initEmptyLive = () => {
  if (pageVariants > 0 || typeof EventSource === "undefined") return;
  let source: EventSource | null = null;
  let liveLost = false;

  const disconnectLive = () => {
    if (!source) return;
    source.close();
    source = null;
  };

  const connectLive = () => {
    if (source) return;
    source = new EventSource(
      "/api/watch?slug=" +
        encodeURIComponent(slug) +
        (page ? "&page=" + encodeURIComponent(page) : ""),
    );
    source.addEventListener("open", () => {
      liveLost = false;
      hideConnectionLost();
    });
    source.addEventListener("error", () => {
      if (liveLost) return;
      liveLost = true;
      showConnectionLost("Lost the connection to live updates");
    });
    source.addEventListener("state", (event) => {
      /** A page created here already navigates to itself; see the canvas. */
      if (canvasShared.leaving) return;
      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch (error) {
        console.error("Could not read the state event", error);
        return;
      }
      if (followLayoutChange(payload) || followPagesChange(payload)) return;
      if (
        payload &&
        Array.isArray(payload.variants) &&
        payload.variants.length > 0
      ) {
        disconnectLive();
        location.reload();
      }
    });
  };

  connectLive();
  window.addEventListener("pagehide", disconnectLive);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) connectLive();
  });
};

import {
  examplePrompt,
  randomPromptIndex,
} from "@/scripts/canvas/example-prompts";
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
import { trashToast } from "@/scripts/common/trash-path";

const { slug, projectName, page, pageVariants, projectDir, trashDir } =
  readProjectData();

export const initDeleteProject = () => {
  const button = document.getElementById("delete-project");
  if (!button) return;

  button.addEventListener("click", () => {
    if (!window.fcDialog) return;
    window.fcDialog.open({
      title: "Delete project",
      text:
        'Are you sure you want to delete "' +
        projectName +
        '"? It has no variants. This action will move the entire project to the trash folder. To restore it, move it back from there.',
      paths: [
        { label: "Current location", value: projectDir },
        { label: "Destination", value: trashDir },
      ],
      confirmLabel: "Delete",
      danger: true,
      wide: true,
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
        if (window.fcToast) window.fcToast.afterReload(trashToast(projectName));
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

const initCopyButton = (id: string, done: string, failed: string) => {
  const button = document.getElementById(id);
  if (!button || !navigator.clipboard) return;

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy || "");
      button.dataset.copied = "";
      setTimeout(() => {
        delete button.dataset.copied;
      }, 1500);
      if (window.fcToast) window.fcToast(done);
    } catch (error) {
      console.error(error);
      if (window.fcToast) window.fcToast(failed, "error");
    }
  });
};

const initNextPrompt = () => {
  const button = document.getElementById("next-prompt");
  const text = document.getElementById("example-prompt");
  const copy = document.getElementById("copy-prompt");
  const box = button?.closest<HTMLElement>(".hint-prompt");
  if (!button || !text || !copy || !box) return;

  button.addEventListener("click", () => {
    const prompt = examplePrompt(
      randomPromptIndex(),
      box.dataset.slug || "",
      box.dataset.pageName || "",
      box.dataset.mobile !== undefined,
    );
    text.textContent = prompt;
    copy.dataset.copy = prompt;
  });
};

export const initCopyPath = () => {
  initCopyButton("copy-path", "Path copied", "Could not copy the path");
  initCopyButton("copy-prompt", "Prompt copied", "Could not copy the prompt");
  initNextPrompt();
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

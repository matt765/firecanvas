import { closeVariantMenu } from "@/scripts/canvas/menus";
import { navigateWhenIdle } from "@/scripts/canvas/note-editor";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import { apiErrorMessage, apiFetch } from "@/scripts/common/api";

const { slug, layout } = readProjectData();

const saveLayout = async (next: string): Promise<string | null> => {
  let response;
  try {
    response = await apiFetch(
      "/api/projects/" + encodeURIComponent(slug) + "/layout",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: next }),
      },
    );
  } catch (error) {
    console.error(error);
    return apiErrorMessage(error);
  }
  if (response.ok) return null;
  const message = await response.text().catch((error: unknown) => {
    console.error(error);
    return "";
  });
  return message || "Request failed (" + response.status + ")";
};

/**
 * The canvas and the single view are different markup, and their scripts hold
 * on to it from the moment they load, so the layout is changed by reloading
 * the same address: `?page=` stays, and no entry is added to the history.
 */
export const initLayoutSwitch = () => {
  const button = document.getElementById("view-layout");
  if (!button) return;

  button.addEventListener("click", async () => {
    closeVariantMenu();
    canvasShared.leaving = true;
    const failure = await saveLayout(layout === "canvas" ? "single" : "canvas");
    if (failure) {
      canvasShared.leaving = false;
      if (window.fcToast) window.fcToast(failure, "error");
      return;
    }
    navigateWhenIdle(() => {
      location.reload();
    });
  });
};

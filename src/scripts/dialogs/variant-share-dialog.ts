import {
  apiErrorMessage,
  apiFetch,
  LONG_API_TIMEOUT_MS,
} from "@/scripts/common/api";
import { dialogToast } from "@/scripts/dialogs/dialog-status";

interface SharedVariant {
  slug: string;
  file: string;
  page: string;
  width: number;
  height: number;
  screenHeight: number;
}

/**
 * One dialog serves every variant on the page; everything that names the
 * variant arrives through `open`.
 */
export const initVariantShareDialog = () => {
  const dialog = document.getElementById(
    "fc-share-variant",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  const toast = dialogToast(dialog);

  const byId = (id: string) =>
    document.getElementById("fc-share-variant-" + id) as HTMLElement;
  const nameText = byId("name");
  const pathRow = byId("path-row");
  const pathText = byId("path");
  const copy = byId("copy");
  const close = byId("close");
  const htmlButton = byId("html") as HTMLButtonElement;
  const pngButton = byId("png") as HTMLButtonElement;
  const pngError = byId("png-error");
  const error = byId("error");
  const options = dialog.querySelector(".sv-options") as HTMLElement;

  let variant: SharedVariant | null = null;
  let controller: AbortController | null = null;
  let copiedTimer: ReturnType<typeof setTimeout> | undefined = undefined;

  const encodedFile = (file: string) =>
    file.split("/").map(encodeURIComponent).join("/");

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

  const actions = [htmlButton, pngButton];

  const setBusy = (button: HTMLButtonElement | null) => {
    const busy = button !== null;
    htmlButton.disabled = busy && button !== htmlButton;
    pngButton.disabled = busy && button !== pngButton;
    actions.forEach((action) => {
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

  /**
   * Runs one request at a time and keeps the dialog's buttons locked while
   * it does. `explain` turns a refusal into what the user should do next.
   */
  const run = async (
    button: HTMLButtonElement,
    request: (signal: AbortSignal) => Promise<Response>,
    handle: (response: Response, signal: AbortSignal) => Promise<void>,
    explain: (status: number, reason: string) => string,
  ) => {
    if (!variant || controller) return;
    const mine = new AbortController();
    controller = mine;
    error.textContent = "";
    pngError.textContent = "";
    setBusy(button);
    try {
      const response = await request(mine.signal);
      if (!response.ok) {
        const reason = await response.text().catch((error: unknown) => {
          console.error(error);
          return "";
        });
        if (mine.signal.aborted) return;
        const noBrowser = button === pngButton && response.status === 501;
        const target = noBrowser ? pngError : error;
        target.textContent =
          explain(response.status, reason) ||
          reason ||
          "Request failed (" + response.status + ")";
        return;
      }
      await handle(response, mine.signal);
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

  const explainPng = (status: number) => {
    if (status === 409) {
      return "Wait for the variant to finish loading, then try again.";
    }
    if (status === 413) {
      return "The page is taller than 16,384 px and cannot be saved as one image.";
    }
    if (status === 500) return "Could not render the page.";
    if (status === 501) {
      return "No Chromium-based browser found on this computer";
    }
    return "";
  };

  htmlButton.addEventListener("click", () => {
    if (!variant) return;
    const slug = variant.slug;
    const file = variant.file;
    const page = variant.page;
    run(
      htmlButton,
      (signal) =>
        apiFetch(
          "/variant/" +
            encodeURIComponent(slug) +
            "/" +
            (page ? encodeURIComponent(page) + "/" : "") +
            encodedFile(file) +
            "?download",
          { signal, cache: "no-store" },
          LONG_API_TIMEOUT_MS,
        ),
      async (response, signal) => {
        const blob = await response.blob();
        if (signal.aborted) return;
        const filename = file.split("/").pop() as string;
        saveBlob(blob, filename);
        toast('Downloaded "' + filename + '"');
      },
      () => "",
    );
  });

  pngButton.addEventListener("click", () => {
    if (!variant) return;
    const { slug, file, width, height, screenHeight, page } = variant;
    if (!(height > 0)) {
      error.textContent = explainPng(409);
      return;
    }
    const query = new URLSearchParams({
      file: file,
      width: String(Math.round(width)),
      height: String(Math.round(height)),
    });
    if (screenHeight > 0) query.set("vh", String(Math.round(screenHeight)));
    if (page) query.set("page", page);
    run(
      pngButton,
      (signal) =>
        apiFetch(
          "/api/export/" + encodeURIComponent(slug) + "/png?" + query,
          {
            signal,
            cache: "no-store",
          },
          LONG_API_TIMEOUT_MS,
        ),
      async (response, signal) => {
        const blob = await response.blob();
        if (signal.aborted) return;
        const filename =
          (page ? page + "-" : "") +
          (file.split("/").pop() as string).replace(/\.html$/i, "") +
          ".png";
        saveBlob(blob, filename);
        toast('Downloaded "' + filename + '"');
      },
      explainPng,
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

  /** Walking out calls off a request, so nothing is saved after the fact. */
  dialog.addEventListener("close", () => {
    if (controller) controller.abort();
    controller = null;
    variant = null;
    setBusy(null);
  });

  window.fcShareVariant = {
    open: ({ slug, file, path, width, height, screenHeight, page }) => {
      if (controller) controller.abort();
      controller = null;
      variant = {
        slug,
        file,
        page: page || "",
        width: Number(width) || 0,
        height: Number(height) || 0,
        screenHeight: Number(screenHeight) || 0,
      };
      nameText.textContent = file;
      pathText.textContent = path || "";
      pathRow.hidden = !path;
      copy.dataset.path = path || "";
      copy.hidden = !path || !navigator.clipboard;
      delete copy.dataset.copied;
      error.textContent = "";
      pngError.textContent = "";
      setBusy(null);
      if (!dialog.open) dialog.showModal();
      close.focus();
    },
  };
};

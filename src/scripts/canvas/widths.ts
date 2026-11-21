import { stage } from "@/scripts/canvas/canvas-dom";
import { loadVariant, updateVariantSize } from "@/scripts/canvas/frames";
import { openMenu, reopening, widthMenu } from "@/scripts/canvas/menus";
import { readProjectData } from "@/scripts/canvas/project-data";
import { scheduleLayout } from "@/scripts/canvas/tile-layout";
import { apiFetch } from "@/scripts/common/api";

const { slug, page } = readProjectData();

const widthReset = document.getElementById("width-reset");
let widthHost: HTMLElement | null = null;

/** How the frame of a variant is drawn again; the canvas and the single view differ. */
type ReloadVariant = (host: HTMLElement) => void;

let widthReload: ReloadVariant | undefined;

/**
 * The width a variant declared stays in `data-width` for good; a width
 * picked here is kept beside it. Otherwise the next state the watcher
 * pushes would quietly wipe the choice while you are still looking.
 */
export const variantWidth = (host: HTMLElement) => {
  return (
    parseInt(host.dataset.widthOverride || host.dataset.width || "0", 10) || 0
  );
};

export const applyVariantWidth = (host: HTMLElement) => {
  const width = variantWidth(host);
  if (!width) return;
  host.style.setProperty("--variant-width", width + "px");
  /** The transform resolves `vw` against this, so it moves with the width. */
  host.dataset.vw = String(width / 100);
  updateVariantSize(host);
};

/**
 * Kept with the project rather than in this browser, so the card on the
 * project list shows the variant the way this canvas does and a second
 * browser sees the same thing. The variant's own markup is never
 * touched: what the file declares and what you are looking at are two
 * different statements.
 */
/** What the server said went wrong, or nothing when it said nothing or failed unexpectedly. */
const readReason = async (response: Response) => {
  if (response.status === 500) return "";
  return response.text().catch((error: unknown) => {
    console.error(error);
    return "";
  });
};

/** Best effort: a refused write costs the choice, not the canvas. */
const saveVariantWidth = async (file: string, width: number) => {
  let reason = "";
  try {
    const response = await apiFetch(
      "/api/projects/" + encodeURIComponent(slug) + "/width",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: file, width: width, page: page }),
      },
    );
    if (!response.ok) {
      reason = await readReason(response);
      throw new Error("Request failed (" + response.status + ")");
    }
    return true;
  } catch (error) {
    console.error("Could not save the width of " + file, error);
    if (window.fcToast)
      window.fcToast(reason || "The new width was not saved", "error");
    return false;
  }
};

/** Puts a width back on the tile and reloads its frame, since the width is baked in at load. */
const reloadIfLoaded = (host: HTMLElement) => {
  if (host.dataset.loaded === "true") loadVariant(host);
};

const restoreOverride = (
  host: HTMLElement,
  override: string | undefined,
  reload: ReloadVariant = reloadIfLoaded,
) => {
  if (override) host.dataset.widthOverride = override;
  else delete host.dataset.widthOverride;
  applyVariantWidth(host);
  reload(host);
};

const setVariantWidth = async (
  host: HTMLElement,
  width: number,
  reload: ReloadVariant = loadVariant,
) => {
  const declared = parseInt(host.dataset.width || "0", 10);
  const keep = width && width !== declared;
  const previous = host.dataset.widthOverride;
  if (keep) {
    host.dataset.widthOverride = String(width);
  } else {
    delete host.dataset.widthOverride;
  }
  const shown = host.dataset.widthOverride;
  applyVariantWidth(host);
  scheduleLayout();
  reload(host);
  if (await saveVariantWidth(host.dataset.file as string, keep ? width : 0))
    return;
  /** A refused save puts the old width back, unless a newer one was picked meanwhile. */
  if (!host.isConnected || host.dataset.widthOverride !== shown) return;
  restoreOverride(host, previous, reload);
  scheduleLayout();
};

/**
 * Every variant on every page of the project in one request, or all of
 * them cleared with a zero. The other pages are not on this canvas, so
 * only the server knows what their variants declare.
 */
export const saveProjectWidth = async (width: number) => {
  let reason = "";
  try {
    const response = await apiFetch(
      "/api/projects/" + encodeURIComponent(slug) + "/width",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true, width: width }),
      },
    );
    if (!response.ok) {
      reason = await readReason(response);
      throw new Error("Request failed (" + response.status + ")");
    }
    return true;
  } catch (error) {
    console.error("Could not save the widths of the project", error);
    if (window.fcToast)
      window.fcToast(reason || "The widths were not saved", "error");
    return false;
  }
};

/** One width across the whole project, every page included. */
export const setCommonWidth = async (width: number) => {
  const nodes: HTMLElement[] = Array.prototype.slice.call(
    stage.querySelectorAll(".variant"),
  );
  const wanted = nodes.map((host) => {
    const declared = parseInt(host.dataset.width || "0", 10);
    return width === declared ? 0 : width;
  });
  const previous = nodes.map((host) => {
    return host.dataset.widthOverride;
  });

  nodes.forEach((host, i) => {
    if (wanted[i]) host.dataset.widthOverride = String(wanted[i]);
    else delete host.dataset.widthOverride;
    applyVariantWidth(host);
    /** A width is baked into the frame at load, so the frame goes again. */
    if (host.dataset.loaded === "true") loadVariant(host);
  });
  scheduleLayout();

  if (await saveProjectWidth(width)) {
    if (window.fcToast) window.fcToast("Every variant set to " + width + " px");
    return;
  }
  nodes.forEach((host, i) => {
    const shown = wanted[i] ? String(wanted[i]) : undefined;
    if (host.isConnected && host.dataset.widthOverride === shown) {
      restoreOverride(host, previous[i]);
    }
  });
  scheduleLayout();
};

/** Applied before the first fetch: the transform bakes `vw` at load. */
export const restoreWidth = (host: HTMLElement) => {
  applyVariantWidth(host);
};

export const openWidthMenu = (
  host: HTMLElement,
  button: HTMLElement,
  reload?: ReloadVariant,
) => {
  if (!widthMenu) return;
  widthHost = host;
  widthReload = reload;
  const current = String(variantWidth(host));
  widthMenu.querySelectorAll<HTMLElement>("[data-width]").forEach((item) => {
    item.dataset.active = item.dataset.width === current ? "true" : "false";
  });
  if (widthReset) {
    const declared = parseInt(host.dataset.width || "0", 10);
    widthReset.hidden = !host.dataset.widthOverride;
    widthReset.textContent = "Back to " + declared + " px";
  }
  openMenu(widthMenu, button);
};

export const initWidthMenu = () => {
  stage.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      ".variant-size",
    );
    if (!button || !widthMenu) return;
    event.stopPropagation();
    const host = button.closest<HTMLElement>(".variant");
    if (!host) return;
    if (reopening(button)) return;

    openWidthMenu(host, button);
  });

  initWidthChoices();
};

/** The entries of the width menu, shared with the single view. */
export const initWidthChoices = () => {
  if (widthMenu) {
    widthMenu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-width]",
      );
      if (!item || !widthHost) return;
      const host = widthHost;
      const reload = widthReload;
      const choice = item.dataset.width as string;
      (widthMenu as HTMLElement).hidePopover();

      if (choice === "reset") {
        setVariantWidth(host, 0, reload);
        return;
      }
      if (choice === "custom") {
        if (!window.fcDialog) return;
        window.fcDialog.open({
          title: "Custom width",
          label: "Width",
          value: String(variantWidth(host)),
          suffix: "px",
          maxLength: 4,
          confirmLabel: "Apply",
          onConfirm: (raw) => {
            const width = /^\d+$/.test(raw) ? parseInt(raw, 10) : NaN;
            if (!Number.isFinite(width) || width < 200 || width > 4000) {
              return "Enter a width between 200 and 4000";
            }
            setVariantWidth(host, width, reload);
            return null;
          },
        });
        return;
      }
      setVariantWidth(host, parseInt(choice, 10), reload);
    });
  }
};

import { variantUrl } from "@/scripts/canvas/frames";
import { order } from "@/scripts/canvas/order";
import { nodeFor } from "@/scripts/canvas/tile-layout";
import {
  stepFile,
  stepForKey,
  stepKeysBlocked,
  VIEWER_STEP_KEYS,
} from "@/scripts/canvas/variant-steps";

// === full-size viewer ===
export const viewer = document.getElementById("viewer");
const viewerStage = document.querySelector(".viewer-stage");
const viewerName = document.getElementById("viewer-name");
const viewerLink = document.getElementById(
  "viewer-link",
) as HTMLAnchorElement | null;
const viewerClose = document.getElementById("viewer-close");
const viewerPrev = document.getElementById(
  "viewer-prev",
) as HTMLButtonElement | null;
const viewerNext = document.getElementById(
  "viewer-next",
) as HTMLButtonElement | null;
let viewerOpener: Element | null = null;
let viewerInert: HTMLElement[] = [];
let viewerFile = "";

/**
 * Everything around the viewer goes inert while it is open, so Tab
 * stays on its controls and the frame instead of the page beneath.
 */
const isolateViewer = () => {
  viewerInert = [];
  for (
    let node = viewer as HTMLElement;
    node.parentElement && node !== document.body;
    node = node.parentElement
  ) {
    Array.prototype.forEach.call(node.parentElement.children, (sibling) => {
      if (sibling === node || sibling.inert || sibling.hasAttribute("popover"))
        return;
      sibling.inert = true;
      viewerInert.push(sibling);
    });
  }
};

/**
 * The viewer builds and discards its frame instead of pointing one at a
 * new variant, for the same reason the canvas does: a navigated frame
 * leaves an entry in the session history.
 */
const mountFrame = (url: string, width: string) => {
  const frame = document.createElement("iframe");
  frame.id = "viewer-frame";
  frame.title = "Variant preview";
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.width = width;
  frame.addEventListener("load", () => {
    frame.dataset.ready = "true";
  });
  frame.src = url;

  if (viewerStage) viewerStage.replaceChildren(frame);
};

/** A step button that would lead past either end of the order is off. */
const syncSteps = () => {
  if (viewerPrev)
    viewerPrev.disabled = stepFile(order, viewerFile, -1) === null;
  if (viewerNext) viewerNext.disabled = stepFile(order, viewerFile, 1) === null;
};

const showFile = (file: string, width: number) => {
  const url = variantUrl(file);
  mountFrame(url, width ? width + "px" : "100%");
  viewerFile = file;
  if (viewerName) viewerName.textContent = file;
  if (viewerLink) viewerLink.href = url;
  syncSteps();
};

export const openViewer = (file: string, width: number) => {
  if (!viewer || !viewerStage) return;
  if (viewer.hidden) viewerOpener = document.activeElement;

  showFile(file, width);
  viewer.hidden = false;
  document.body.style.overflow = "hidden";
  isolateViewer();
  if (viewerClose) viewerClose.focus();
};

/** Moves to the neighbour in the canvas order, at its own width as a tile shows it. */
const stepViewer = (step: number) => {
  if (!viewer || viewer.hidden) return;
  const file = stepFile(order, viewerFile, step);
  if (!file) return;
  const host = nodeFor(file);
  const vw = host ? parseFloat(host.dataset.vw as string) : 0;
  showFile(file, vw ? vw * 100 : 0);
  /** A button switched off under the focus would drop it to the page. */
  if (viewerPrev?.disabled && document.activeElement === viewerPrev) {
    viewerNext?.focus();
  }
  if (viewerNext?.disabled && document.activeElement === viewerNext) {
    viewerPrev?.focus();
  }
};

export const closeViewer = () => {
  if (!viewer || !viewerStage || viewer.hidden) return;
  viewer.hidden = true;
  viewerStage.replaceChildren();
  document.body.style.overflow = "";
  viewerInert.forEach((node) => {
    node.inert = false;
  });
  viewerInert = [];
  const opener = viewerOpener as HTMLElement | null;
  viewerOpener = null;
  if (opener && opener.isConnected) opener.focus();
};

export const initViewer = () => {
  if (viewerClose) viewerClose.addEventListener("click", closeViewer);
  if (viewerPrev) {
    viewerPrev.addEventListener("click", () => {
      stepViewer(-1);
    });
  }
  if (viewerNext) {
    viewerNext.addEventListener("click", () => {
      stepViewer(1);
    });
  }

  /** A key pressed inside the frame stays there, so only one outside it steps. */
  document.addEventListener("keydown", (event) => {
    if (!viewer || viewer.hidden) return;
    const step = stepForKey(event, VIEWER_STEP_KEYS);
    if (!step || stepKeysBlocked(event)) return;
    event.preventDefault();
    stepViewer(step);
  });

  document.addEventListener("firecanvas:variant-changed", (event) => {
    const { file } = (event as CustomEvent<{ file: string }>).detail;
    if (!viewer || viewer.hidden || file !== viewerFile) return;
    const frame = document.getElementById("viewer-frame");
    mountFrame(variantUrl(file), frame ? frame.style.width : "100%");
    syncSteps();
  });
};

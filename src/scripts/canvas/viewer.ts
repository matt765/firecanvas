import { stage } from "@/scripts/canvas/canvas-dom";
import { variantUrl } from "@/scripts/canvas/frames";

// === full-size viewer ===
export const viewer = document.getElementById("viewer");
const viewerStage = document.querySelector(".viewer-stage");
const viewerName = document.getElementById("viewer-name");
const viewerLink = document.getElementById(
  "viewer-link",
) as HTMLAnchorElement | null;
const viewerClose = document.getElementById("viewer-close");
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

export const openViewer = (file: string, width: number) => {
  if (!viewer || !viewerStage) return;
  const url = variantUrl(file);
  if (viewer.hidden) viewerOpener = document.activeElement;

  mountFrame(url, width ? width + "px" : "100%");
  viewerFile = file;
  if (viewerName) viewerName.textContent = file;
  if (viewerLink) viewerLink.href = url;
  viewer.hidden = false;
  document.body.style.overflow = "hidden";
  isolateViewer();
  if (viewerClose) viewerClose.focus();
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

  document.addEventListener("firecanvas:variant-changed", (event) => {
    const { file } = (event as CustomEvent<{ file: string }>).detail;
    if (!viewer || viewer.hidden || file !== viewerFile) return;
    const frame = document.getElementById("viewer-frame");
    mountFrame(variantUrl(file), frame ? frame.style.width : "100%");
  });

  stage.addEventListener("click", (event) => {
    const button = (event.target as Element).closest(".variant-open");
    if (!button) return;
    event.stopPropagation();
    const host = button.closest<HTMLElement>(".variant");
    if (!host) return;
    const vw = parseFloat(host.dataset.vw as string);
    openViewer(host.dataset.file as string, vw ? vw * 100 : 0);
  });
};

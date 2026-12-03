import { stage } from "@/scripts/canvas/canvas-dom";
import {
  closeVariantMenu,
  menuFile,
  variantMenu,
} from "@/scripts/canvas/menus";
import {
  noteButtonHint,
  notePrompt,
  openNoteCount,
} from "@/scripts/canvas/note-prompt";
import { canvasShared, readProjectData } from "@/scripts/canvas/project-data";
import type { Note } from "@/utils/notes";

const { slug, page, pages: loadedPages } = readProjectData();

const noteButton = document.getElementById("note-mode");
const promptItem = document.getElementById(
  "variant-menu-prompt",
) as HTMLButtonElement | null;

export const pageName = () => {
  if (!page) return "";
  const pages = canvasShared.pages || loadedPages;
  const found = pages.list.find((entry) => entry.dir === page);
  return found ? found.name : page;
};

const shownFiles = () => {
  return Array.from(
    stage.querySelectorAll<HTMLElement>(".variant"),
    (node) => node.dataset.file || "",
  );
};

/** The count on the note button and the menu entry that needs an open note. */
export const syncNoteHints = (notes: Note[]) => {
  const tooltip = noteButton ? noteButton.closest(".tooltip") : null;
  const bubble = tooltip ? tooltip.querySelector(".bubble") : null;
  if (bubble) {
    bubble.textContent = noteButtonHint(openNoteCount(notes, shownFiles()));
  }
  if (promptItem) {
    promptItem.hidden = !menuFile || openNoteCount(notes, [menuFile]) === 0;
  }
};

export const initNotePrompt = (getNotes: () => Note[]) => {
  if (!variantMenu || !promptItem) return;

  variantMenu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") syncNoteHints(getNotes());
  });

  /**
   * Held open for a moment, as Copy path is, so the entry can say it worked.
   * The label is read once: a second click would otherwise keep "Copied".
   */
  const label = promptItem.textContent;
  promptItem.addEventListener("click", async () => {
    if (!menuFile || !navigator.clipboard) return;
    const text = notePrompt(menuFile, slug, pageName());
    try {
      await navigator.clipboard.writeText(text);
      promptItem.textContent = "Copied";
      setTimeout(() => {
        promptItem.textContent = label;
        closeVariantMenu();
      }, 900);
      if (window.fcToast) window.fcToast("Prompt copied");
    } catch (error) {
      console.error(error);
      closeVariantMenu();
      if (window.fcToast) window.fcToast("Could not copy the prompt", "error");
    }
  });
};

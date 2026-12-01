import {
  closeVariantMenu,
  placeMenu,
  setTrackNoteEditor,
} from "@/scripts/canvas/menus";
import {
  findNote,
  makePin,
  noteLayer,
  notePopover,
  type NotePress,
  notes,
  notesUrl,
  placePin,
  requestAnchor,
  setNotes,
} from "@/scripts/canvas/notes";
import { toast } from "@/scripts/canvas/variant-actions";
import { variantWidth } from "@/scripts/canvas/widths";
import { apiErrorMessage, apiFetch } from "@/scripts/common/api";

interface NoteDraft {
  file: string;
  x: number;
  y: number;
  width: number;
  pin: HTMLElement;
  anchor: Promise<{ selector: string; text: string } | null>;
}

export const noteEditor = document.getElementById("note-editor");
export const noteText = document.getElementById(
  "note-text",
) as HTMLTextAreaElement | null;
const noteError = document.getElementById("note-error");
const btnNoteSave = document.getElementById(
  "note-save",
) as HTMLButtonElement | null;
const btnNoteCancel = document.getElementById("note-cancel");

export let noteDraft: NoteDraft | null = null;
let noteSaving = false;
let pendingNavigation: (() => void) | null = null;

const showNoteError = (message: string) => {
  if (!noteError) return;
  noteError.textContent = message;
  noteError.hidden = false;
};

export const closeNoteEditor = () => {
  if (noteDraft) noteDraft.pin.remove();
  noteDraft = null;
  if (noteText) noteText.value = "";
  if (noteError) noteError.hidden = true;
  if (noteEditor && noteEditor.matches(":popover-open"))
    noteEditor.hidePopover();
  if (pendingNavigation) {
    const go = pendingNavigation;
    pendingNavigation = null;
    go();
  }
};

/** A reload would throw away the note being written, so it waits for the editor to close. */
export const navigateWhenIdle = (go: () => void) => {
  if (noteDraft && noteText && noteText.value.trim()) {
    pendingNavigation = go;
    return;
  }
  go();
};

/**
 * Opens the editor on a pin already placed by the caller. A second click
 * elsewhere moves the note being written, text and all. Shared with the
 * single view, which lays its pins out on its own.
 */
export const startNoteDraft = (
  layer: Element,
  pin: HTMLElement,
  draft: {
    file: string;
    x: number;
    y: number;
    width: number;
    frame: HTMLIFrameElement;
  },
) => {
  if (!noteEditor) return;
  closeVariantMenu();
  if (notePopover && notePopover.matches(":popover-open"))
    notePopover.hidePopover();
  if (noteDraft) noteDraft.pin.remove();

  pin.dataset.pending = "";
  pin.setAttribute("aria-label", "New note");
  layer.appendChild(pin);

  noteDraft = {
    file: draft.file,
    x: Math.round(draft.x),
    y: Math.round(draft.y),
    width: draft.width,
    pin: pin,
    anchor: requestAnchor(draft.frame, draft.x, draft.y),
  };
  if (noteError) noteError.hidden = true;
  if (!noteEditor.matches(":popover-open")) noteEditor.showPopover();
  placeMenu(noteEditor, pin);
  if (noteText) noteText.focus();
};

export const openNoteEditor = (press: NotePress) => {
  const layer = noteLayer(press.host);
  if (!layer || !noteEditor) return;
  const width = variantWidth(press.host) || press.frame.offsetWidth;
  const pin = makePin();
  placePin(pin, press.x, press.y, width);
  startNoteDraft(layer, pin, {
    file: press.host.dataset.file as string,
    x: press.x,
    y: press.y,
    width: width,
    frame: press.frame,
  });
};

const saveNote = async () => {
  const draft = noteDraft;
  if (!draft || !noteText) return;
  const text = noteText.value.trim();
  if (!text) {
    showNoteError("Write something first");
    return;
  }
  if (noteSaving) return;
  noteSaving = true;
  if (btnNoteSave) btnNoteSave.disabled = true;
  try {
    const anchor = await draft.anchor;
    const response = await apiFetch(notesUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file: draft.file,
        x: draft.x,
        y: draft.y,
        width: draft.width,
        text: text,
        anchor: anchor,
      }),
    });
    if (!response.ok) {
      const message = await response.text().catch((error: unknown) => {
        console.error(error);
        return "";
      });
      showNoteError(message || "Request failed (" + response.status + ")");
      return;
    }
    const payload = await response.json();
    if (noteDraft === draft) closeNoteEditor();
    if (payload && payload.note && !findNote(payload.note.id)) {
      setNotes(notes.concat([payload.note]));
    }
    toast("Note added");
  } catch (error) {
    console.error("Could not save the note", error);
    showNoteError(apiErrorMessage(error));
  } finally {
    noteSaving = false;
    if (btnNoteSave) btnNoteSave.disabled = false;
  }
};

export const layerOpen = () => {
  return Boolean(
    document.querySelector(
      'dialog[open], [data-vaul-drawer][data-state="open"]',
    ),
  );
};

/** Hidden under a dialog or the settings drawer and shown again with its text when they close. */
const syncNoteEditorLayer = () => {
  if (!noteEditor || !noteDraft) return;
  const covered = layerOpen();
  const shown = noteEditor.matches(":popover-open");
  if (covered && shown) {
    noteEditor.hidePopover();
  } else if (!covered && !shown) {
    noteEditor.showPopover();
    placeMenu(noteEditor, noteDraft.pin);
  }
};

export const initNoteEditor = () => {
  if (noteEditor) {
    noteEditor.addEventListener("submit", (event) => {
      event.preventDefault();
      saveNote();
    });
    noteEditor.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeNoteEditor();
      }
    });
    const trackNoteEditor = () => {
      if (noteDraft && noteEditor.matches(":popover-open"))
        placeMenu(noteEditor, noteDraft.pin);
    };
    setTrackNoteEditor(trackNoteEditor);
    window.addEventListener("resize", trackNoteEditor);
  }
  if (btnNoteCancel) btnNoteCancel.addEventListener("click", closeNoteEditor);
};

export const initNoteEditorLayer = () => {
  new MutationObserver(syncNoteEditorLayer).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open", "data-state"],
  });
};

import {
  openAnchor,
  openPanel,
  placeMenu,
  setOpenAnchor,
  setOpenPanel,
} from "@/scripts/canvas/menus";
import {
  fillNotePopover,
  findNote,
  type Note,
  noteOpenId,
  notePopover,
  notes,
  notesUrl,
  setNoteOpenId,
  setNotes,
} from "@/scripts/canvas/notes";
import { toast } from "@/scripts/canvas/variant-actions";
import { apiErrorMessage, apiFetch } from "@/scripts/common/api";

const notePopoverText = document.getElementById("note-popover-text");
const noteDone = document.getElementById(
  "note-done",
) as HTMLInputElement | null;
const noteEditText = document.getElementById(
  "note-edit-text",
) as HTMLTextAreaElement | null;
const noteEditError = document.getElementById("note-edit-error");
const noteViewFoot = document.getElementById("note-view-foot");
const noteEditFoot = document.getElementById("note-edit-foot");
const btnNoteEdit = document.getElementById("note-edit");
const btnNoteEditSave = document.getElementById(
  "note-edit-save",
) as HTMLButtonElement | null;
const btnNoteEditCancel = document.getElementById("note-edit-cancel");
const btnNoteDelete = document.getElementById("note-delete");

export const setNoteEditing = (on: boolean) => {
  if (notePopoverText) notePopoverText.hidden = on;
  if (noteEditText) noteEditText.hidden = !on;
  if (noteViewFoot) noteViewFoot.hidden = on;
  if (noteEditFoot) noteEditFoot.hidden = !on;
  if (noteEditError) noteEditError.hidden = true;
};

/** Resolves to the updated note, or to null once the error is shown or said. */
const patchNote = async (
  id: string,
  patch: object,
  onError: (message: string) => void,
): Promise<Note | null> => {
  try {
    const response = await apiFetch(notesUrl({ id: id }), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      const message = await response.text().catch((error: unknown) => {
        console.error(error);
        return "";
      });
      onError(message || "Request failed (" + response.status + ")");
      return null;
    }
    const payload = await response.json();
    const note = payload && payload.note ? payload.note : null;
    if (note) {
      setNotes(notes.map((item) => (item.id === note.id ? note : item)));
    }
    return note;
  } catch (error) {
    console.error("Could not update the note", error);
    onError(apiErrorMessage(error));
    return null;
  }
};

/** Resolves to the message for the open dialog, or to nothing once the note is gone. */
const deleteNote = async (id: string) => {
  try {
    const response = await apiFetch(notesUrl({ id: id }), {
      method: "DELETE",
    });
    /** Already gone from the file is as good as deleted. */
    if (!response.ok && response.status !== 404) {
      const message = await response.text().catch((error: unknown) => {
        console.error(error);
        return "";
      });
      return message || "Request failed (" + response.status + ")";
    }
  } catch (error) {
    console.error("Could not delete the note", error);
    return apiErrorMessage(error);
  }
  setNotes(
    notes.filter((note) => {
      return note.id !== id;
    }),
  );
  toast("Note deleted");
  return undefined;
};

export const initNotePopover = () => {
  if (btnNoteEdit && noteEditText) {
    btnNoteEdit.addEventListener("click", () => {
      const note = findNote(noteOpenId);
      if (!note) return;
      noteEditText.value = note.text;
      setNoteEditing(true);
      if (openAnchor) placeMenu(notePopover as HTMLElement, openAnchor);
      noteEditText.focus();
    });
  }

  if (btnNoteEditCancel) {
    btnNoteEditCancel.addEventListener("click", () => {
      setNoteEditing(false);
      if (openAnchor) placeMenu(notePopover as HTMLElement, openAnchor);
    });
  }

  if (btnNoteEditSave && noteEditText) {
    btnNoteEditSave.addEventListener("click", async () => {
      const id = noteOpenId;
      const text = noteEditText.value.trim();
      const showError = (message: string) => {
        if (noteOpenId !== id || !noteEditError) return;
        noteEditError.textContent = message;
        noteEditError.hidden = false;
      };
      if (!id) return;
      if (!text) {
        showError("Write something first");
        return;
      }
      btnNoteEditSave.disabled = true;
      const note = await patchNote(id, { text: text }, showError);
      btnNoteEditSave.disabled = false;
      if (!note) return;
      if (noteOpenId === id) {
        setNoteEditing(false);
        fillNotePopover(note);
        if (openAnchor) placeMenu(notePopover as HTMLElement, openAnchor);
      }
      toast("Note updated");
    });
  }

  if (noteDone) {
    noteDone.addEventListener("change", async () => {
      const id = noteOpenId;
      if (!id) return;
      const done = noteDone.checked;
      noteDone.disabled = true;
      const note = await patchNote(id, { done: done }, () => {
        toast("Could not update the note", "error");
      });
      noteDone.disabled = false;
      if (!note && noteOpenId === id) noteDone.checked = !done;
    });
  }

  if (notePopover) {
    notePopover.addEventListener("toggle", (event) => {
      if (event.newState !== "closed") return;
      setNoteEditing(false);
      setNoteOpenId(null);
      if (openPanel === notePopover) {
        setOpenPanel(null);
        setOpenAnchor(null);
      }
    });
  }

  if (btnNoteDelete) {
    btnNoteDelete.addEventListener("click", () => {
      const id = noteOpenId;
      if (!id || !window.fcDialog) return;
      if (notePopover && notePopover.matches(":popover-open"))
        notePopover.hidePopover();
      window.fcDialog.open({
        title: "Delete note",
        text: "Delete this note? This cannot be undone.",
        confirmLabel: "Delete",
        danger: true,
        onConfirm: () => {
          return deleteNote(id);
        },
      });
    });
  }
};

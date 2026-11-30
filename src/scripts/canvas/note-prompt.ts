interface NoteState {
  file: string;
  done: boolean;
}

export const NOTE_BUTTON_LABEL = "Add note";

/** Open notes of the given variants: the ones on the canvas, or one alone. */
export const openNoteCount = (notes: NoteState[], files: string[]) => {
  return notes.filter((note) => {
    return !note.done && files.includes(note.file);
  }).length;
};

export const noteButtonHint = (open: number) => {
  return NOTE_BUTTON_LABEL + " (Currently: " + Math.max(0, open) + ")";
};

/** What the user hands an agent to apply the notes of one variant. */
export const notePrompt = (file: string, slug: string, pageName?: string) => {
  return (
    "Apply the open notes on the variant " +
    file +
    ' in the FireCanvas project "' +
    slug +
    '"' +
    (pageName ? ', page "' + pageName + '"' : "") +
    ". Follow AGENTS.md."
  );
};

import { describe, expect, it } from "vitest";

import {
  noteButtonHint,
  notePrompt,
  openNoteCount,
} from "@/scripts/canvas/note-prompt";
import { trashToast } from "@/scripts/common/trash-path";

describe("open notes", () => {
  const notes = [
    { file: "a.html", done: false },
    { file: "a.html", done: true },
    { file: "b.html", done: false },
    { file: "b.html", done: false },
  ];

  it("counts the notes not done, on the shown variants or on one", () => {
    expect(openNoteCount(notes, ["a.html", "b.html"])).toBe(3);
    expect(openNoteCount(notes, ["a.html"])).toBe(1);
    expect(openNoteCount(notes, ["c.html"])).toBe(0);
    expect(openNoteCount([], ["a.html"])).toBe(0);
  });

  it("leaves out the notes of a file that is not on the canvas", () => {
    expect(openNoteCount(notes, ["b.html"])).toBe(2);
    expect(openNoteCount(notes, [])).toBe(0);
  });

  it("puts the count in the tooltip of the note button", () => {
    expect(noteButtonHint(0)).toBe("Add note (Currently: 0)");
    expect(noteButtonHint(1)).toBe("Add note (Currently: 1)");
    expect(noteButtonHint(3)).toBe("Add note (Currently: 3)");
  });

  it("names the page only when it is not the first one", () => {
    expect(notePrompt("a.html", "demo")).toBe(
      'Apply the open notes on the variant a.html in the FireCanvas project "demo". Follow AGENTS.md.',
    );
    expect(notePrompt("a.html", "demo", "Pricing")).toBe(
      'Apply the open notes on the variant a.html in the FireCanvas project "demo", page "Pricing". Follow AGENTS.md.',
    );
  });
});

describe("trash toast", () => {
  it("names what moved and where it went", () => {
    expect(trashToast("aurora-dark.html")).toBe(
      '"aurora-dark.html" moved to projects/_trash',
    );
  });
});

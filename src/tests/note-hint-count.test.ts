import { describe, expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ files: [] as string[] }));
const bubble = vi.hoisted(() => ({ textContent: "" }));

vi.mock("@/scripts/canvas/canvas-dom", () => ({
  stage: {
    querySelectorAll: () =>
      shown.files.map((file) => ({ dataset: { file: file } })),
  },
}));

vi.mock("@/scripts/canvas/menus", () => ({
  closeVariantMenu: vi.fn(),
  menuFile: null,
  variantMenu: null,
}));

vi.mock("@/scripts/canvas/project-data", () => ({
  canvasShared: { pages: undefined },
  readProjectData: () => ({ slug: "demo", page: "" }),
}));

vi.stubGlobal("document", {
  getElementById: (id: string) =>
    id === "note-mode"
      ? { closest: () => ({ querySelector: () => bubble }) }
      : null,
});

const { syncNoteHints } = await import("@/scripts/canvas/note-prompt-menu");

const note = (file: string, done = false) => ({
  id: file + String(done),
  file: file,
  x: 0,
  y: 0,
  width: 1440,
  text: "",
  anchor: null,
  done: done,
  createdAt: "",
});

describe("open notes on the note button", () => {
  it("counts only the variants on the canvas, as the list changes", () => {
    const notes = [note("a.html"), note("b.html"), note("gone.html")];
    shown.files = ["a.html", "b.html"];
    syncNoteHints(notes);
    expect(bubble.textContent).toBe("Add note (Currently: 2)");

    shown.files = ["a.html"];
    syncNoteHints(notes);
    expect(bubble.textContent).toBe("Add note (Currently: 1)");

    shown.files = ["a.html", "gone.html"];
    syncNoteHints(notes);
    expect(bubble.textContent).toBe("Add note (Currently: 2)");

    shown.files = [];
    syncNoteHints(notes);
    expect(bubble.textContent).toBe("Add note (Currently: 0)");
  });
});

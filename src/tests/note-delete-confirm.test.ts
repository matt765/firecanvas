import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FcDialogOptions } from "@/scripts/common/global-api";

type Listener = () => unknown;

const state = vi.hoisted(() => ({
  openId: null as string | null,
  notes: [{ id: "n1" }, { id: "n2" }],
  popoverOpen: true,
}));

const hidePopover = vi.hoisted(() => vi.fn());
const setNotes = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/scripts/canvas/menus", () => ({
  openAnchor: null,
  openPanel: null,
  placeMenu: vi.fn(),
  setOpenAnchor: vi.fn(),
  setOpenPanel: vi.fn(),
}));

vi.mock("@/scripts/canvas/notes", () => ({
  fillNotePopover: vi.fn(),
  findNote: vi.fn(),
  get noteOpenId() {
    return state.openId;
  },
  notePopover: {
    addEventListener: vi.fn(),
    hidePopover: () => {
      hidePopover();
      state.popoverOpen = false;
    },
    matches: () => state.popoverOpen,
  },
  get notes() {
    return state.notes;
  },
  notesUrl: (query: { id: string }) => "/notes?id=" + query.id,
  setNoteOpenId: vi.fn(),
  setNotes: setNotes,
}));

vi.mock("@/scripts/canvas/variant-actions", () => ({ toast: toast }));

const listeners: Record<string, Listener> = {};
const open = vi.fn<(config: FcDialogOptions) => Promise<boolean>>(() =>
  Promise.resolve(false),
);
const fetchMock = vi.fn<typeof fetch>();

vi.stubGlobal("document", {
  getElementById: (id: string) => ({
    addEventListener: (type: string, listener: Listener) => {
      listeners[id + ":" + type] = listener;
    },
  }),
});
vi.stubGlobal("window", { fcDialog: { open: open } });
vi.stubGlobal("fetch", fetchMock);
vi.stubGlobal("console", { ...console, error: vi.fn() });

const { initNotePopover } = await import("@/scripts/canvas/note-popover");

const pressDelete = async () => {
  await listeners["note-delete:click"]();
  return open.mock.calls[0][0];
};

const confirmDialog = (config: FcDialogOptions) =>
  (config.onConfirm as NonNullable<FcDialogOptions["onConfirm"]>)("");

describe("deleting a note", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.openId = "n1";
    state.popoverOpen = true;
    initNotePopover();
  });

  it("asks first, with the dialog the variants use", async () => {
    const config = await pressDelete();

    expect(config.title).toBe("Delete note");
    expect(config.confirmLabel).toBe("Delete");
    expect(config.danger).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setNotes).not.toHaveBeenCalled();
  });

  it("closes the popover before the dialog opens", async () => {
    await pressDelete();

    expect(hidePopover.mock.invocationCallOrder[0]).toBeLessThan(
      open.mock.invocationCallOrder[0],
    );
  });

  it("does nothing without an open note", async () => {
    state.openId = null;
    await listeners["note-delete:click"]();

    expect(open).not.toHaveBeenCalled();
    expect(hidePopover).not.toHaveBeenCalled();
  });

  it("deletes the note that was open, after the popover has let go of it", async () => {
    const config = await pressDelete();
    state.openId = null;
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    const failure = await confirmDialog(config);

    expect(failure).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/notes?id=n1",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(setNotes).toHaveBeenCalledWith([{ id: "n2" }]);
    expect(toast).toHaveBeenCalledWith("Note deleted");
  });

  it("treats a note already gone from the file as deleted", async () => {
    const config = await pressDelete();
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

    expect(await confirmDialog(config)).toBeUndefined();
    expect(setNotes).toHaveBeenCalledWith([{ id: "n2" }]);
  });

  it("reports a refused delete into the dialog and keeps the note", async () => {
    const config = await pressDelete();
    fetchMock.mockResolvedValue(new Response("Locked", { status: 500 }));

    expect(await confirmDialog(config)).toBe("Locked");
    expect(setNotes).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("reports an unreachable server into the dialog", async () => {
    const config = await pressDelete();
    fetchMock.mockRejectedValue(new Error("offline"));

    expect(await confirmDialog(config)).toBe("Could not reach the server");
    expect(setNotes).not.toHaveBeenCalled();
  });
});

import { stage, wrap } from "@/scripts/canvas/canvas-dom";
import {
  openMenu,
  openPanel,
  placeMenu,
  reopening,
  setOpenAnchor,
  trackMenu,
  variantMenu,
  viewMenu,
  widthMenu,
} from "@/scripts/canvas/menus";
import {
  closeNoteEditor,
  initNoteEditor,
  initNoteEditorLayer,
  layerOpen,
  noteDraft,
  noteEditor,
  noteText,
  openNoteEditor,
} from "@/scripts/canvas/note-editor";
import { initNotePopover, setNoteEditing } from "@/scripts/canvas/note-popover";
import {
  initNotePrompt,
  syncNoteHints,
} from "@/scripts/canvas/note-prompt-menu";
import { scopeLike } from "@/scripts/canvas/order";
import { readProjectData } from "@/scripts/canvas/project-data";
import { onScrollbar, scale } from "@/scripts/canvas/transform";
import { viewer } from "@/scripts/canvas/viewer";
import type { Note } from "@/utils/notes";

const { slug, page } = readProjectData();

export type { Note };

export interface NotePress {
  id: number;
  sx: number;
  sy: number;
  host: HTMLElement;
  frame: HTMLIFrameElement;
  x: number;
  y: number;
}

// === notes ===

const btnNote = document.getElementById("note-mode");
export const notePopover = document.getElementById("note-popover");
const notePopoverText = document.getElementById("note-popover-text");
const noteDone = document.getElementById(
  "note-done",
) as HTMLInputElement | null;
const noteDoneIcon = document.getElementById(
  "note-done-icon",
) as HTMLTemplateElement | null;
const NOTES_URL = "/api/projects/" + encodeURIComponent(slug) + "/notes";
const NOTE_CLICK_SLOP = 5;

export const notesUrl = (query?: Record<string, string>) => {
  const params = new URLSearchParams(query || {});
  if (page) params.set("page", page);
  const text = params.toString();
  return NOTES_URL + (text ? "?" + text : "");
};
const ANCHOR_TIMEOUT_MS = 300;

export let notes: Note[] = [];
let notesVersion = 0;
let noteMode = false;
let notePress: NotePress | null = null;
export let noteOpenId: string | null = null;
let anchorSeq = 0;

export const setNoteOpenId = (id: string | null) => {
  noteOpenId = id;
};

export const findNote = (id: string | null | undefined) => {
  return (
    notes.find((note) => {
      return note.id === id;
    }) || null
  );
};

export const setNotes = (list: Note[]) => {
  notes = list;
  notesVersion++;
  renderNotes();
};

export const noteLayer = (host: HTMLElement) => {
  const crop = host.querySelector(".variant-crop");
  if (!crop) return null;
  let layer = crop.querySelector(".note-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "note-layer";
    scopeLike(stage, layer);
    crop.appendChild(layer);
  }
  return layer;
};

export const makePin = () => {
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = "note-pin";
  /** Tab skips the whole canvas, pins included. */
  pin.tabIndex = -1;
  scopeLike(stage, pin);
  return pin;
};

/** Across a width change a note keeps its share of the width; the height stays. */
export const placePin = (
  pin: HTMLElement,
  x: number,
  y: number,
  width: number,
) => {
  const share = width > 0 ? x / width : 0;
  pin.style.left = "calc(var(--variant-width, 1440px) * " + share + ")";
  pin.style.top = y + "px";
};

export const fillNotePopover = (note: Note) => {
  if (notePopoverText) notePopoverText.textContent = note.text;
  if (noteDone && !noteDone.disabled) noteDone.checked = note.done === true;
};

/** The single view draws its own pins; the canvas never sets this. */
let viewRenderer: (() => void) | null = null;

export const setNoteRenderer = (render: () => void) => {
  viewRenderer = render;
};

/**
 * Drawn again from scratch on every change. Tiles cloned for new
 * variants carry the pins of the tile they were cloned from, so every
 * layer is emptied, except for the pin of a note still being written.
 */
export const renderNotes = () => {
  if (viewRenderer) {
    viewRenderer();
    return;
  }
  stage.querySelectorAll<HTMLElement>(".variant").forEach((host) => {
    const layer = noteLayer(host);
    if (!layer) return;
    Array.prototype.slice.call(layer.children).forEach((child) => {
      if (!noteDraft || child !== noteDraft.pin) child.remove();
    });
    let count = 0;
    notes.forEach((note) => {
      if (note.file !== host.dataset.file) return;
      count++;
      const pin = makePin();
      pin.dataset.noteId = note.id;
      pin.setAttribute("aria-label", "Note " + count);
      if (note.done && noteDoneIcon && noteDoneIcon.content.firstElementChild) {
        pin.dataset.done = "";
        pin.appendChild(noteDoneIcon.content.firstElementChild.cloneNode(true));
      } else {
        if (note.done) pin.dataset.done = "";
        pin.textContent = String(count);
      }
      placePin(pin, note.x, note.y, note.width);
      layer.appendChild(pin);
    });
  });
  syncNoteHints(notes);

  if (notePopover && notePopover.matches(":popover-open")) {
    const note = findNote(noteOpenId);
    const pin = note
      ? stage.querySelector<HTMLElement>(
          '.note-pin[data-note-id="' + CSS.escape(note.id) + '"]',
        )
      : null;
    if (!note || !pin) {
      notePopover.hidePopover();
    } else {
      fillNotePopover(note);
      if (openPanel === notePopover) {
        setOpenAnchor(pin);
        placeMenu(notePopover, pin);
      }
    }
  }
};

const loadNotes = async () => {
  const version = notesVersion;
  try {
    const response = await fetch(notesUrl(), {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const message = await response.text().catch((error: unknown) => {
        console.error(error);
        return "";
      });
      throw new Error(message || "Request failed (" + response.status + ")");
    }
    const payload = await response.json();
    /** A live update that landed first is newer than this answer. */
    if (version !== notesVersion) return;
    if (payload && Array.isArray(payload.notes)) setNotes(payload.notes);
  } catch (error) {
    console.error("Could not load the notes", error);
    if (window.fcToast) window.fcToast("Could not load the notes", "error");
  }
};

const setNoteMode = (on: boolean) => {
  noteMode = on;
  notePress = null;
  if (on) wrap.dataset.noting = "";
  else delete wrap.dataset.noting;
  if (btnNote) btnNote.setAttribute("aria-pressed", String(on));
};

/**
 * The frame is sandboxed, so only its own script can tell what sits
 * under a point. No answer in time just means no anchor.
 */
export const requestAnchor = (
  frame: HTMLIFrameElement,
  x: number,
  y: number,
) => {
  return new Promise<{ selector: string; text: string } | null>((resolve) => {
    const target = frame.contentWindow;
    if (!target) {
      resolve(null);
      return;
    }
    const id = ++anchorSeq;
    const timer = setTimeout(() => {
      finish(null);
    }, ANCHOR_TIMEOUT_MS);

    const finish = (anchor: { selector: string; text: string } | null) => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(anchor);
    };

    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== target || !data || data.__fc !== 3 || data.id !== id)
        return;
      const anchor = data.anchor;
      const valid =
        anchor &&
        typeof anchor.selector === "string" &&
        anchor.selector.length > 0 &&
        anchor.selector.length <= 1000 &&
        typeof anchor.text === "string";
      finish(
        valid
          ? { selector: anchor.selector, text: anchor.text.slice(0, 120) }
          : null,
      );
    };

    window.addEventListener("message", onMessage);
    try {
      target.postMessage({ __fc: 2, id: id, x: x, y: y }, "*");
    } catch (error) {
      console.error(error);
      finish(null);
    }
  });
};

export const initNotes = () => {
  if (btnNote) {
    btnNote.addEventListener("click", () => {
      setNoteMode(!noteMode);
    });
  }

  initNoteEditor();
  initNotePopover();
  initNotePrompt(() => notes);

  /** A pin is a control: pressing it must not start a pan or a new note. */
  stage.addEventListener("pointerdown", (event) => {
    if ((event.target as Element).closest(".note-pin")) event.stopPropagation();
  });

  stage.addEventListener("click", (event) => {
    const pin = (event.target as Element).closest<HTMLElement>(".note-pin");
    if (!pin) return;
    event.stopPropagation();
    if (pin.dataset.pending !== undefined) {
      if (noteText) noteText.focus();
      return;
    }
    if (!notePopover || reopening(pin)) return;
    const note = findNote(pin.dataset.noteId);
    if (!note) return;
    if (notePopover.matches(":popover-open")) notePopover.hidePopover();
    setNoteEditing(false);
    noteOpenId = note.id;
    fillNotePopover(note);
    openMenu(notePopover, pin);
  });

  /**
   * Every press pans the canvas, so a note is a press that lets go
   * without moving. The point is read at the press, before any pan, and
   * the frame's box already carries both the zoom and the crop's scroll.
   */
  wrap.addEventListener("pointerdown", (event) => {
    notePress = null;
    if (!noteMode || event.button !== 0 || !event.isPrimary) return;
    const target = event.target as Element | null;
    const crop =
      target && target.closest ? target.closest(".variant-crop") : null;
    if (!crop || onScrollbar(event)) return;
    const host = crop.closest<HTMLElement>(".variant");
    const frame = crop.querySelector("iframe");
    if (!host || !frame) return;
    const box = frame.getBoundingClientRect();
    const k = scale || 1;
    const x = (event.clientX - box.left) / k;
    const y = (event.clientY - box.top) / k;
    if (x < 0 || y < 0 || x > frame.offsetWidth || y > frame.offsetHeight)
      return;
    notePress = {
      id: event.pointerId,
      sx: event.clientX,
      sy: event.clientY,
      host: host,
      frame: frame,
      x: x,
      y: y,
    };
  });

  wrap.addEventListener("pointerup", (event) => {
    const press = notePress;
    notePress = null;
    if (!press || press.id !== event.pointerId || !noteMode) return;
    const moved =
      Math.abs(event.clientX - press.sx) + Math.abs(event.clientY - press.sy);
    if (moved >= NOTE_CLICK_SLOP) return;
    openNoteEditor(press);
  });

  wrap.addEventListener("pointercancel", () => {
    notePress = null;
  });

  /** Scrolling a cropped variant moves its notes, and the open one with them. */
  stage.addEventListener("scroll", trackMenu, true);

  initNoteEditorLayer();

  /**
   * Read in the capture phase, before anything else closes on this key:
   * Escape belongs to whatever else is open, and only otherwise to the notes.
   */
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (noteEditor && noteEditor.contains(event.target as Node)) return;
      const busy =
        layerOpen() ||
        (viewer && !viewer.hidden) ||
        [variantMenu, widthMenu, viewMenu, notePopover].some((menu) => {
          return menu && menu.matches(":popover-open");
        });
      if (busy) return;
      if (noteDraft) {
        closeNoteEditor();
        return;
      }
      if (noteMode) setNoteMode(false);
    },
    true,
  );

  loadNotes();
};

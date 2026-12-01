import {
  openMenu,
  openPanel,
  placeMenu,
  reopening,
  setOpenAnchor,
  trackMenu,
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
  startNoteDraft,
} from "@/scripts/canvas/note-editor";
import { initNotePopover, setNoteEditing } from "@/scripts/canvas/note-popover";
import {
  noteButtonHint,
  notePrompt,
  openNoteCount,
} from "@/scripts/canvas/note-prompt";
import { pageName } from "@/scripts/canvas/note-prompt-menu";
import {
  fillNotePopover,
  findNote,
  noteOpenId,
  notePopover,
  notes,
  notesUrl,
  setNoteOpenId,
  setNoteRenderer,
  setNotes,
} from "@/scripts/canvas/notes";
import { readProjectData } from "@/scripts/canvas/project-data";
import { variantWidth } from "@/scripts/canvas/widths";

const { slug, page } = readProjectData();

/** Messages shared with the frame's own script (variant-html.ts). */
const HEIGHT_MESSAGE = 1;
const MODE_MESSAGE = 11;
const POINT_MESSAGE = 12;
const SCROLL_MESSAGE = 13;
const ESCAPE_MESSAGE = 14;

const btnNote = document.getElementById("note-mode");
const noteDoneIcon = document.getElementById(
  "note-done-icon",
) as HTMLTemplateElement | null;
const promptItem = document.getElementById(
  "single-menu-prompt",
) as HTMLButtonElement | null;
const singleMenu = document.getElementById("single-menu");

let noteMode = false;
let scrollX = 0;
let scrollY = 0;
let shownFrame: HTMLIFrameElement | null = null;
let renderedFile = "";
let revealedFrame: HTMLIFrameElement | null = null;
let waitingFrame: HTMLIFrameElement | null = null;
let revealTimer: ReturnType<typeof setTimeout> | undefined;
/** The frame's fade in SingleView.astro is 160 ms. */
const FRAME_FADE_MS = 180;

const isPoint = (x: unknown, y: unknown) => {
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 0 &&
    y >= 0
  );
};

const makePin = () => {
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = "note-pin";
  return pin;
};

/** As on the canvas, a note keeps its share of the width across a width change. */
const placePin = (pin: HTMLElement, x: number, y: number, width: number) => {
  const share = width > 0 ? x / width : 0;
  pin.style.left = share * 100 + "%";
  pin.style.top = y + "px";
};

/** Fetched again whenever the stream may have missed a change. */
export const refreshSingleNotes = async () => {
  try {
    const response = await fetch(notesUrl(), {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Status " + response.status);
    const payload = await response.json();
    if (payload && Array.isArray(payload.notes)) setNotes(payload.notes);
  } catch (error) {
    console.error("Could not load the notes", error);
  }
};

/** The `notes` event of the single view's own stream. */
export const followNotesEvent = (event: MessageEvent) => {
  let payload;
  try {
    payload = JSON.parse(event.data);
  } catch (error) {
    console.error("Could not read the notes event", error);
    return;
  }
  if (!payload || (payload.page || "") !== page) return;
  /** The file may be half-edited by hand, so the last good notes stay. */
  if (payload.error) {
    console.error("Could not read the notes: " + payload.error);
    return;
  }
  if (Array.isArray(payload.notes)) setNotes(payload.notes);
};

export const initSingleNotes = () => {
  const stage = document.querySelector<HTMLElement>(".single-stage");
  const sidebar = document.querySelector<HTMLElement>(".single-sidebar");
  const layer = stage
    ? stage.querySelector<HTMLElement>(".single-note-layer")
    : null;
  const pins = layer
    ? layer.querySelector<HTMLElement>(".single-note-pins")
    : null;
  if (!stage || !sidebar || !layer || !pins) return;

  const currentFrame = () => {
    return stage.querySelector<HTMLIFrameElement>(
      "iframe:not([data-incoming])",
    );
  };

  const activeFile = () => {
    const tab = sidebar.querySelector<HTMLElement>(
      '.single-tab[data-active="true"]',
    );
    return tab ? tab.dataset.file || "" : "";
  };

  const tabFiles = () => {
    return Array.from(
      sidebar.querySelectorAll<HTMLElement>(".single-tab"),
      (tab) => tab.dataset.file || "",
    );
  };

  const syncHints = () => {
    const tooltip = btnNote ? btnNote.closest(".tooltip") : null;
    const bubble = tooltip ? tooltip.querySelector(".bubble") : null;
    if (bubble) {
      bubble.textContent = noteButtonHint(openNoteCount(notes, tabFiles()));
    }
    if (promptItem) {
      const file = activeFile();
      promptItem.hidden = !file || openNoteCount(notes, [file]) === 0;
    }
  };

  /**
   * The pins wait for the frame of the variant they belong to: until it has
   * loaded, the stage still shows the previous page at its own scroll.
   */
  const syncShown = () => {
    const frame = currentFrame();
    if (
      !frame ||
      frame.title !== activeFile() ||
      frame.dataset.ready !== "true"
    ) {
      clearTimeout(revealTimer);
      waitingFrame = null;
      revealedFrame = null;
      pins.hidden = true;
      return;
    }
    /**
     * A frame swapped in for the same variant has already faded in over the
     * old one (frame-swap.ts), so its pins stay on screen.
     */
    if (
      revealedFrame === frame ||
      (revealedFrame && revealedFrame.title === frame.title)
    ) {
      revealedFrame = frame;
      pins.hidden = false;
      return;
    }
    pins.hidden = true;
    if (waitingFrame === frame) return;
    clearTimeout(revealTimer);
    waitingFrame = frame;
    /** After the frame's own fade, so a see-through pin never sits over the bare stage. */
    revealTimer = setTimeout(() => {
      waitingFrame = null;
      revealedFrame = frame;
      syncShown();
    }, FRAME_FADE_MS);
  };

  /** Another variant ends the notes being placed, and a note being written with them. */
  const leaveVariant = () => {
    if (noteDraft) closeNoteEditor();
    if (noteMode) setNoteMode(false);
  };

  /** Drawn again from scratch on every change, keeping the pin of a note still being written. */
  const render = () => {
    const file = activeFile();
    if (renderedFile && file !== renderedFile) leaveVariant();
    renderedFile = file;
    syncShown();
    Array.from(pins.children).forEach((child) => {
      if (!noteDraft || child !== noteDraft.pin) child.remove();
    });
    let count = 0;
    notes.forEach((note) => {
      if (note.file !== file) return;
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
      pins.appendChild(pin);
    });
    syncHints();

    if (notePopover && notePopover.matches(":popover-open")) {
      const note = findNote(noteOpenId);
      const pin = note
        ? pins.querySelector<HTMLElement>(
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

  /** The pins ride on the page's scroll, and an open note follows its pin. */
  const followScroll = () => {
    pins.style.translate = -scrollX + "px " + -scrollY + "px";
    trackMenu();
  };

  const sendMode = (frame: HTMLIFrameElement) => {
    try {
      if (frame.contentWindow) {
        frame.contentWindow.postMessage(
          { __fc: MODE_MESSAGE, on: noteMode },
          "*",
        );
      }
    } catch (error) {
      console.error(error);
    }
  };

  const setNoteMode = (on: boolean) => {
    noteMode = on;
    if (btnNote) btnNote.setAttribute("aria-pressed", String(on));
    stage.querySelectorAll("iframe").forEach(sendMode);
  };

  /** A new frame starts at its top, with the pins of whatever it shows. */
  const followFrame = () => {
    const frame = currentFrame();
    if (frame === shownFrame) {
      syncShown();
      return;
    }
    shownFrame = frame;
    scrollX = 0;
    scrollY = 0;
    followScroll();
    render();
  };

  const openDraft = (frame: HTMLIFrameElement, x: number, y: number) => {
    const file = activeFile();
    const tab = sidebar.querySelector<HTMLElement>(
      '.single-tab[data-active="true"]',
    );
    if (!file || !tab) return;
    const width = variantWidth(tab) || frame.offsetWidth;
    const pin = makePin();
    placePin(pin, x, y, width);
    startNoteDraft(pins, pin, {
      file: file,
      x: x,
      y: y,
      width: width,
      frame: frame,
    });
  };

  const leaveNotes = () => {
    if (noteDraft) {
      closeNoteEditor();
      return;
    }
    if (noteMode) setNoteMode(false);
  };

  setNoteRenderer(render);
  initNoteEditor();
  initNotePopover();
  initNoteEditorLayer();

  if (btnNote) {
    btnNote.addEventListener("click", () => {
      setNoteMode(!noteMode);
    });
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data.__fc !== "number") return;
    /** A frame that has just loaded learns whether notes are being placed. */
    if (data.__fc === HEIGHT_MESSAGE) {
      if (!noteMode) return;
      stage.querySelectorAll("iframe").forEach((frame) => {
        if (frame.contentWindow === event.source) sendMode(frame);
      });
      return;
    }
    const frame = currentFrame();
    if (!frame || frame.contentWindow !== event.source) return;
    if (data.__fc === SCROLL_MESSAGE && isPoint(data.x, data.y)) {
      scrollX = data.x;
      scrollY = data.y;
      followScroll();
    } else if (
      data.__fc === POINT_MESSAGE &&
      noteMode &&
      isPoint(data.x, data.y)
    ) {
      openDraft(frame, data.x, data.y);
    } else if (data.__fc === ESCAPE_MESSAGE) {
      leaveNotes();
    }
  });

  pins.addEventListener("click", (event) => {
    const pin = (event.target as Element).closest<HTMLElement>(".note-pin");
    if (!pin) return;
    if (pin.dataset.pending !== undefined) {
      if (noteText) noteText.focus();
      return;
    }
    if (!notePopover || reopening(pin)) return;
    const note = findNote(pin.dataset.noteId);
    if (!note) return;
    if (notePopover.matches(":popover-open")) notePopover.hidePopover();
    setNoteEditing(false);
    setNoteOpenId(note.id);
    fillNotePopover(note);
    openMenu(notePopover, pin);
  });

  /** A wide variant scrolls the stage sideways, and its pins with it. */
  stage.addEventListener("scroll", trackMenu);

  new MutationObserver(followFrame).observe(stage, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-incoming", "data-ready", "title"],
  });
  new MutationObserver(render).observe(sidebar, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-active", "data-file"],
  });

  if (promptItem) {
    promptItem.addEventListener("click", async () => {
      const file = activeFile();
      if (!file || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(notePrompt(file, slug, pageName()));
        if (window.fcToast) window.fcToast("Prompt copied");
      } catch (error) {
        console.error(error);
        if (window.fcToast)
          window.fcToast("Could not copy the prompt", "error");
      }
    });
  }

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
        [singleMenu, widthMenu, viewMenu, notePopover].some((menu) => {
          return menu && menu.matches(":popover-open");
        });
      if (busy) return;
      leaveNotes();
    },
    true,
  );

  followFrame();
  refreshSingleNotes();
};

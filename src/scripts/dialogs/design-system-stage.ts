type PreviewView = "sample" | "spec";

/** A preview quicker than this never shows the spinner; one that shows it keeps it this long. */
const SPINNER_DELAY = 400;
const SPINNER_MIN = 400;

export interface StageHooks {
  /** The key the project uses now. */
  saved: () => string;
  /** Saves a style and answers with an error message, or null once saved. */
  use: (key: string) => Promise<string | null>;
  /** Makes the cell of a key visible in the grid, clearing a search that hides it. */
  reveal: (key: string) => HTMLElement | null;
}

/**
 * The preview layer over the picker: one style at a time, the full width of a
 * web variant, with the arrows walking the styles the grid shows. Leaving it,
 * in any way, always lands back on the picker.
 */
export const initDesignSystemStage = (
  dialog: HTMLDialogElement,
  grid: HTMLElement,
  hooks: StageHooks,
) => {
  const form = document.getElementById("ds-form") as HTMLFormElement;
  const browse = document.getElementById("ds-browse") as HTMLElement;
  const view = document.getElementById("ds-stage-view") as HTMLElement;
  const holder = document.getElementById("ds-stage-frame") as HTMLElement;
  const name = document.getElementById("ds-stage-name") as HTMLElement;
  const error = document.getElementById("ds-stage-error") as HTMLElement;
  const back = document.getElementById("ds-back") as HTMLElement;
  const closeButton = document.getElementById("ds-stage-close") as HTMLElement;
  const prev = document.getElementById("ds-prev") as HTMLElement;
  const next = document.getElementById("ds-next") as HTMLElement;
  const useButton = document.getElementById("ds-use") as HTMLButtonElement;
  const current = form.querySelector(".ds-stage-current") as HTMLButtonElement;
  const viewButtons: HTMLButtonElement[] = Array.prototype.slice.call(
    form.querySelectorAll(".ds-view"),
  );
  let at = -1;
  let openKey = "";
  /** Changed by the toggle alone: stepping to another style keeps it. */
  let shownView: PreviewView = "sample";
  let latest: HTMLIFrameElement | null = null;
  let spinnerTimer = 0;
  let spinnerSince = 0;

  const stopSpinner = () => {
    window.clearTimeout(spinnerTimer);
    spinnerSince = 0;
    delete view.dataset.loading;
  };

  const shown = (): HTMLElement[] =>
    Array.prototype.slice.call(
      grid.querySelectorAll(".ds-cell[data-preview]:not([hidden])"),
    );

  const keyAt = () => {
    const cell = shown()[at];
    return cell ? (cell.dataset.key as string) : "";
  };

  /**
   * The new frame loads hidden under the one on show and takes its place once
   * it has loaded, so a style is never seen before it is ready. A new frame
   * rather than a navigated one: a navigated frame leaves an entry in the
   * session history. The spinner waits before it shows, so a quick preview
   * never flashes it, and once shown it stays long enough not to flicker.
   */
  const mount = (url: string) => {
    const frame = document.createElement("iframe");
    frame.title = "Design system preview";
    frame.setAttribute("sandbox", "");
    frame.dataset.loading = "";
    latest = frame;
    if (!spinnerSince) {
      window.clearTimeout(spinnerTimer);
      spinnerTimer = window.setTimeout(() => {
        spinnerSince = performance.now();
        view.dataset.loading = "";
      }, SPINNER_DELAY);
    }
    const reveal = () => {
      if (frame !== latest) return;
      /** A copy: removing from the live list would skip the frame after each one removed. */
      const children: Element[] = Array.prototype.slice.call(holder.children);
      children.forEach((child) => {
        if (child !== frame) child.remove();
      });
      delete frame.dataset.loading;
      stopSpinner();
    };
    frame.addEventListener("load", () => {
      if (frame !== latest) return;
      const left = spinnerSince
        ? SPINNER_MIN - (performance.now() - spinnerSince)
        : 0;
      if (left > 0) window.setTimeout(reveal, left);
      else reveal();
    });
    frame.src = url;
    holder.append(frame);
  };

  /** The bar only: what is on show, what is in use, and what the button can do. */
  const paintBar = () => {
    const key = keyAt();
    const saved = hooks.saved();
    const cell = shown()[at];
    if (cell) {
      const tile = cell.querySelector(".ds-tile") as HTMLElement;
      name.textContent = (tile.textContent as string).trim();
    }
    viewButtons.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        button.dataset.view === shownView ? "true" : "false",
      );
    });
    const savedCell = grid.querySelector<HTMLElement>(
      `.ds-cell[data-key="${CSS.escape(saved)}"]`,
    );
    current.disabled = !savedCell || !savedCell.dataset.preview;
    const state = key === saved ? "selected" : "use";
    useButton.dataset.state = state;
    useButton.disabled = state !== "use";
  };

  const load = () => {
    const cell = shown()[at];
    if (cell) mount((cell.dataset.preview as string) + "?view=" + shownView);
  };

  const open = (index: number) => {
    const list = shown();
    if (!list.length) return;
    at = (index + list.length) % list.length;
    openKey = keyAt();
    error.textContent = "";
    form.dataset.view = "show";
    browse.inert = true;
    paintBar();
    load();
  };

  const close = () => {
    form.dataset.view = "browse";
    browse.inert = false;
    at = -1;
    latest = null;
    stopSpinner();
    /** Dropped rather than left running behind the grid. */
    holder.replaceChildren();
  };

  /** Focus goes back to the style that was open, not out of the dialog. */
  const leave = () => {
    const cell = shown()[at];
    close();
    const show = cell && cell.querySelector<HTMLElement>(".ds-show");
    /** Without scrolling: the grid stays where the user left it. */
    if (show) show.focus({ preventScroll: true });
  };

  /** The style the project uses, or the first one when it uses none that has a preview. */
  const openSaved = () => {
    const cell = hooks.reveal(hooks.saved());
    const index = cell ? shown().indexOf(cell) : -1;
    open(index === -1 ? 0 : index);
    if (form.dataset.view === "show") back.focus();
  };

  /**
   * Called once a save settles, which may be after the button stopped waiting
   * on it. A save can take a card out of the grid, so the open style is found
   * again by its key rather than trusted to keep its place.
   */
  const refresh = () => {
    if (form.dataset.view !== "show") return;
    const index = shown().findIndex((cell) => cell.dataset.key === openKey);
    if (index !== -1) at = index;
    paintBar();
  };

  grid.addEventListener("click", (event) => {
    const show = (event.target as Element).closest(".ds-show");
    if (!show) return;
    event.stopPropagation();
    open(shown().indexOf(show.closest(".ds-cell") as HTMLElement));
    back.focus();
  });

  viewButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const chosen = button.dataset.view as PreviewView;
      if (chosen === shownView) return;
      shownView = chosen;
      paintBar();
      load();
    });
  });

  useButton.addEventListener("click", async () => {
    const key = keyAt();
    if (!key) return;
    useButton.disabled = true;
    error.textContent = (await hooks.use(key)) ?? "";
    paintBar();
  });

  current.addEventListener("click", () => {
    const cell = hooks.reveal(hooks.saved());
    if (!cell || !cell.dataset.preview) return;
    open(shown().indexOf(cell));
  });

  back.addEventListener("click", leave);
  closeButton.addEventListener("click", leave);
  prev.addEventListener("click", () => open(at - 1));
  next.addEventListener("click", () => open(at + 1));

  /** Arrow keys walk the styles while one is open, as on any gallery. */
  dialog.addEventListener("keydown", (event) => {
    if (form.dataset.view !== "show") return;
    if (event.key === "ArrowLeft") open(at - 1);
    else if (event.key === "ArrowRight") open(at + 1);
    else return;
    event.preventDefault();
  });

  /** Escape steps out of a style first, and only then out of the dialog. */
  dialog.addEventListener("cancel", (event) => {
    if (form.dataset.view !== "show") return;
    event.preventDefault();
    leave();
  });

  dialog.addEventListener("close", close);

  return { close, openSaved, refresh };
};

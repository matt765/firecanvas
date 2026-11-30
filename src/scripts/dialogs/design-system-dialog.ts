import { apiFetch } from "@/scripts/common/api";
import { initDesignSystemStage } from "@/scripts/dialogs/design-system-stage";

const NONE = ":none";
const OWN = ":own";

/** A term found in the card's name or its one-line blurb, in any letter case. */
export const matchesStyle = (name: string, blurb: string, term: string) => {
  const wanted = term.trim().toLowerCase();
  if (!wanted) return true;
  return (
    name.toLowerCase().indexOf(wanted) !== -1 ||
    blurb.toLowerCase().indexOf(wanted) !== -1
  );
};

/**
 * One grid, one pick: no style, the project's own DESIGN.md when it has one,
 * or a catalog style. A click saves at once by copying the style into the
 * project; a project with its own file keeps it, and the grid only lets the
 * user look. Done and the close button only ever close.
 */
export const initDesignSystemDialog = () => {
  const dialog = document.getElementById(
    "ds-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  const form = document.getElementById("ds-form") as HTMLFormElement;
  const grid = document.getElementById("ds-grid") as HTMLElement;
  const empty = document.getElementById("ds-empty") as HTMLElement;
  const search = document.getElementById("ds-search") as HTMLInputElement;
  const error = document.getElementById("ds-error") as HTMLElement;
  const full = document.getElementById("ds-full") as HTMLButtonElement;
  const gridCurrent = form.querySelector(
    ".ds-grid-current",
  ) as HTMLButtonElement;
  const cells: HTMLElement[] = Array.prototype.slice.call(
    grid.querySelectorAll(".ds-cell"),
  );

  const slug = dialog.dataset.slug as string;
  const ownName = dialog.dataset.ownName || "DESIGN.md";
  const trashText = dialog.dataset.trash || "";
  let saved = dialog.dataset.current || NONE;
  let picked = saved;
  /** The last key asked for, and whether a save is under way: saves run one at a time. */
  let wanted = saved;
  let busy = false;
  /** What the project used when the dialog opened, to tell on closing whether it changed. */
  let openedWith = saved;

  const tileOf = (cell: HTMLElement) =>
    cell.querySelector<HTMLButtonElement>(".ds-tile");

  const cellOf = (key: string) =>
    cells.find((cell) => cell.dataset.key === key) ?? null;

  const labelOf = (key: string): string => {
    const cell = cellOf(key);
    const tile = cell && tileOf(cell);
    return tile ? (tile.textContent as string).trim() : key;
  };

  const showCurrent = () => {
    form.querySelectorAll(".ds-current-name").forEach((node) => {
      node.textContent = labelOf(saved);
    });
  };

  const visibleTiles = () =>
    cells
      .filter((cell) => !cell.hidden)
      .map(tileOf)
      .filter((tile): tile is HTMLButtonElement => !!tile && !tile.disabled);

  /** One Tab stop for the group: the picked style, or the first one shown. */
  const rove = () => {
    const tiles = visibleTiles();
    const current =
      tiles.find((tile) => tile.dataset.key === picked) || tiles[0];
    cells.forEach((cell) => {
      const tile = tileOf(cell);
      if (tile) tile.tabIndex = tile === current ? 0 : -1;
    });
  };

  const paint = () => {
    cells.forEach((cell) => {
      const tile = tileOf(cell);
      if (!tile) return;
      tile.setAttribute(
        "aria-checked",
        cell.dataset.key === picked ? "true" : "false",
      );
    });
    rove();
  };

  const filter = () => {
    let count = 0;
    cells.forEach((cell) => {
      const hit = matchesStyle(
        cell.dataset.name as string,
        cell.dataset.blurb || "",
        search.value,
      );
      cell.hidden = !hit;
      if (hit) count += 1;
    });
    empty.hidden = count > 0;
    rove();
  };

  /** A cell hidden by the search is brought back by clearing the search. */
  const reveal = (key: string): HTMLElement | null => {
    const cell = cellOf(key);
    if (cell && cell.hidden) {
      search.value = "";
      filter();
    }
    return cell;
  };

  /** The project's own file is gone once replaced, so its card and note go too. */
  const dropOwn = () => {
    const cell = cellOf(OWN);
    if (cell) {
      cells.splice(cells.indexOf(cell), 1);
      cell.remove();
    }
    const note = document.getElementById("ds-own-note");
    if (note) note.remove();
  };

  /**
   * The only way the project's own DESIGN.md is lost, so it is asked first,
   * every time, and the server is told the user agreed.
   */
  const confirmReplace = async (key: string): Promise<boolean> => {
    if (!window.fcDialog) return false;
    const action =
      key === NONE
        ? "Choosing no design system moves it to " +
          trashText +
          ". Move it back from there to restore it."
        : 'Using "' +
          labelOf(key) +
          '" replaces it. Your DESIGN.md goes to ' +
          trashText +
          ". Move it back from there to restore it.";
    return window.fcDialog.open({
      title: "Replace your own DESIGN.md?",
      text: 'This project has its own DESIGN.md ("' + ownName + '"). ' + action,
      confirmLabel: key === NONE ? "Move to trash" : "Replace it",
      danger: true,
    });
  };

  /** Answers with the reason it failed, or null once the project uses the key. */
  const store = async (key: string): Promise<string | null> => {
    const id = key === NONE ? null : key;
    const replaceOwn = saved === OWN;
    try {
      const response = await apiFetch(
        "/api/projects/" + encodeURIComponent(slug) + "/design-system",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: id, replaceOwn: replaceOwn }),
        },
      );
      if (!response.ok) return await response.text();
      if (replaceOwn) dropOwn();
      saved = key;
      dialog.dataset.current = saved;
      showCurrent();
      document.querySelectorAll(".js-design-system").forEach((button) => {
        button.toggleAttribute("data-active", saved !== NONE);
      });
      return null;
    } catch (err) {
      console.error("Could not save the design system", err);
      return "Could not save it. Is the server still running?";
    }
  };

  const announce = () => {
    if (saved === openedWith || !window.fcToast) return;
    window.fcToast(
      saved === NONE
        ? "Design system removed"
        : 'Design system set to "' + labelOf(saved) + '"',
    );
  };

  /**
   * Clicks that come while a save runs are not sent alongside it: the loop
   * sends the last one once it is done, so the last click always wins and two
   * copies never race for the file.
   */
  const choose = async (key: string): Promise<string | null> => {
    if (key === OWN) return null;
    /** Nothing else is saved while the question is open: the confirm dialog covers this one. */
    if (saved === OWN && key !== saved) {
      if (busy) return null;
      if (!(await confirmReplace(key))) return null;
    }
    wanted = key;
    picked = key;
    error.textContent = "";
    paint();
    if (busy) return null;
    busy = true;
    let failed: string | null = null;
    while (wanted !== saved) {
      const target = wanted;
      failed = await store(target);
      if (failed && wanted === target) wanted = saved;
    }
    busy = false;
    picked = saved;
    paint();
    if (failed) error.textContent = failed;
    stage.refresh();
    if (!dialog.open) announce();
    return failed;
  };

  const stage = initDesignSystemStage(dialog, grid, {
    saved: () => saved,
    use: choose,
    reveal,
  });

  grid.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target.closest(".ds-show")) return;
    const cell = target.closest<HTMLElement>(".ds-cell");
    const tile = cell && tileOf(cell);
    if (!cell || !tile || tile.disabled) return;
    void choose(cell.dataset.key as string);
  });

  /** Arrow keys only move the focus; a click, Enter or Space picks. */
  grid.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement;
    if (!target.classList.contains("ds-tile")) return;
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const tiles = visibleTiles();
    const at = tiles.indexOf(target as HTMLButtonElement);
    const tile = tiles[(at + step + tiles.length) % tiles.length];
    if (!tile) return;
    tiles.forEach((each) => {
      each.tabIndex = each === tile ? 0 : -1;
    });
    tile.focus();
  });

  gridCurrent.addEventListener("click", () => {
    const cell = reveal(saved);
    if (!cell) return;
    cell.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const tile = tileOf(cell);
    if (tile && !tile.disabled) tile.focus({ preventScroll: true });
  });

  search.addEventListener("input", filter);

  full.addEventListener("click", stage.openSaved);

  /** Enter in the search field would submit the form; a pick is saved on its own. */
  form.addEventListener("submit", (event) => {
    event.preventDefault();
  });

  /**
   * The toast waits for the dialog to be gone, and only says something
   * changed. A save still running when it closes says so once it is done.
   */
  dialog.addEventListener("close", () => {
    if (!busy) announce();
  });

  showCurrent();

  window.fcDesignSystem = {
    open: () => {
      openedWith = saved;
      picked = saved;
      stage.close();
      error.textContent = "";
      search.value = "";
      filter();
      paint();
      dialog.showModal();
      /** After showModal: a closed dialog has no layout, so a scroll set before it is lost. */
      grid.scrollTop = 0;
    },
  };
};

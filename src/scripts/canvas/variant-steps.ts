/** The single view steps through its list both ways, the viewer only sideways. */
export const SINGLE_STEP_KEYS: ReadonlyMap<string, number> = new Map([
  ["ArrowUp", -1],
  ["ArrowLeft", -1],
  ["ArrowDown", 1],
  ["ArrowRight", 1],
]);

export const VIEWER_STEP_KEYS: ReadonlyMap<string, number> = new Map([
  ["ArrowLeft", -1],
  ["ArrowRight", 1],
]);

/**
 * The overlays that stop the canvas keys (transform.ts), and the note editor:
 * a step leaves the variant, which would throw away the note being written.
 */
const KEY_OVERLAYS =
  'dialog[open], [data-vaul-drawer][data-state="open"], [popover="auto"]:popover-open:not(#note-popover), #note-editor:popover-open';

const TYPING_TAGS = ["INPUT", "TEXTAREA", "SELECT"];

/** Where the selected variant comes from on the way in: the first one unless the address names another. */
export const startIndex = (
  files: readonly string[],
  requested: string | null,
): number => {
  if (!requested) return 0;
  const at = files.indexOf(requested);
  return at === -1 ? 0 : at;
};

/** The neighbour one step away, or null past either end: the list does not wrap. */
export const stepFile = (
  files: readonly string[],
  current: string,
  step: number,
): string | null => {
  const at = files.indexOf(current);
  if (at === -1) return null;
  const next = at + step;
  return next >= 0 && next < files.length ? files[next] : null;
};

/** The step a key asks for, or 0 for a key that is not a step or carries a modifier. */
export const stepForKey = (
  event: KeyboardEvent,
  keys: ReadonlyMap<string, number>,
): number => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return 0;
  }
  return keys.get(event.key) ?? 0;
};

/** The steps stand down while a text field, a dialog, a menu or the Settings drawer owns the keyboard. */
export const stepKeysBlocked = (event: KeyboardEvent): boolean => {
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (
    target &&
    (TYPING_TAGS.includes(target.tagName) || target.isContentEditable)
  ) {
    return true;
  }
  return document.querySelector(KEY_OVERLAYS) !== null;
};

/**
 * Escape hides the tooltip in use until the pointer and the focus have
 * both left it, so it can be put away without moving either.
 */
export const initTooltipDismiss = () => {
  const DISMISSED = "data-tooltip-dismissed";

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      document
        .querySelectorAll(".tooltip:hover, .tooltip:focus-within")
        .forEach((tooltip) => tooltip.setAttribute(DISMISSED, ""));
    },
    true,
  );

  const release = () => {
    document.querySelectorAll("[" + DISMISSED + "]").forEach((tooltip) => {
      if (!tooltip.matches(":hover, :focus-within")) {
        tooltip.removeAttribute(DISMISSED);
      }
    });
  };

  document.addEventListener("pointerover", release);
  document.addEventListener("focusin", release);
};

/**
 * A hover-only tooltip still shows for a control reached with Tab; the
 * attribute tells that apart from focus left behind by a click.
 */
export const initKeyboardFocus = () => {
  const root = document.documentElement;

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Tab") root.dataset.keyboardFocus = "";
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    () => {
      delete root.dataset.keyboardFocus;
    },
    true,
  );
};

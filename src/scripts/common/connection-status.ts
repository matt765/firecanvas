/** A toast with no timer: it stays until the live stream is back. */
export const showConnectionLost = (message: string): void => {
  const indicator = document.getElementById("fc-connection");
  if (!indicator) return;
  indicator.textContent = message;
  if (indicator.dataset.open) return;

  if (
    typeof indicator.showPopover === "function" &&
    !indicator.matches(":popover-open")
  ) {
    indicator.showPopover();
    indicator.getBoundingClientRect();
  }
  indicator.dataset.open = "true";
};

export const hideConnectionLost = (): void => {
  const indicator = document.getElementById("fc-connection");
  if (indicator) delete indicator.dataset.open;
};

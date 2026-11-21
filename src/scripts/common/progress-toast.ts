/**
 * A toast that stays while a batch of work runs, under the regular one. The
 * counter is hidden from screen readers and the start is said once, so a
 * reader is not interrupted by every step.
 */
export const showProgressToast = (
  label: string,
  done: number,
  total: number,
): void => {
  const toast = document.getElementById("fc-progress-toast");
  if (!toast || toast.dataset.dismissed) return;
  const text = toast.querySelector("[data-progress-text]");
  const spoken = toast.querySelector("[data-progress-spoken]");
  if (text) text.textContent = `${label} ${done}/${total}`;
  if (toast.dataset.open) return;

  if (
    typeof toast.showPopover === "function" &&
    !toast.matches(":popover-open")
  ) {
    toast.showPopover();
    toast.getBoundingClientRect();
  }
  toast.dataset.open = "true";
  /** A live region is only heard once it is on screen before its text changes. */
  requestAnimationFrame(() => {
    if (spoken && toast.dataset.open) spoken.textContent = label;
  });
};

const hideProgressToast = (): void => {
  const toast = document.getElementById("fc-progress-toast");
  if (!toast) return;
  delete toast.dataset.open;
  const spoken = toast.querySelector("[data-progress-spoken]");
  if (spoken) spoken.textContent = "";
};

/** A dismissal lasts until the batch it hid is over. */
export const resetProgressToast = (): void => {
  const toast = document.getElementById("fc-progress-toast");
  if (!toast) return;
  hideProgressToast();
  delete toast.dataset.dismissed;
};

export const initProgressToast = (): void => {
  const toast = document.getElementById("fc-progress-toast");
  if (!toast) return;
  toast.addEventListener("click", () => {
    toast.dataset.dismissed = "true";
    hideProgressToast();
  });
};

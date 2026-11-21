/**
 * A toast lives outside the dialog, so an open modal hides it from assistive
 * technology. The region is added empty, ahead of time: one that appears
 * together with its text is not announced.
 */
export const dialogToast = (dialog: HTMLElement) => {
  const status = document.createElement("p");
  status.className = "fc-toast-spoken";
  status.role = "status";
  dialog.appendChild(status);

  return (message: string, tone?: string) => {
    status.role = tone === "error" ? "alert" : "status";
    status.textContent = message;
    if (window.fcToast) window.fcToast(message, tone);
  };
};

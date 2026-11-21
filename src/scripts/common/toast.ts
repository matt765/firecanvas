import type { FcToast } from "@/scripts/common/global-api";

export const initToast = () => {
  const toast = document.getElementById("fc-toast");
  if (!toast) return;

  const VISIBLE_MS = 3000;
  const ERROR_VISIBLE_MS = 8000;
  const CARRY_KEY = "firecanvas.toast";
  let timer: ReturnType<typeof setTimeout> | null = null;

  const hold = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const hide = () => {
    delete toast.dataset.open;
    hold();
  };

  const startTimer = () => {
    hold();
    const isError = toast.dataset.tone === "error";
    if (isError && toast.matches(":hover")) return;
    timer = setTimeout(hide, isError ? ERROR_VISIBLE_MS : VISIBLE_MS);
  };

  const show = (message: string, tone?: string) => {
    const isError = tone === "error";
    toast.role = isError ? "alert" : "status";
    toast.ariaLive = isError ? "assertive" : "polite";
    toast.textContent = message;
    if (tone) toast.dataset.tone = tone;
    else delete toast.dataset.tone;
    if (typeof toast.showPopover === "function") {
      if (toast.matches(":popover-open")) toast.hidePopover();
      toast.showPopover();
      toast.getBoundingClientRect();
    }
    toast.dataset.open = "true";
    startTimer();
  };

  toast.addEventListener("click", hide);
  toast.addEventListener("mouseenter", () => {
    if (toast.dataset.tone === "error") hold();
  });
  toast.addEventListener("mouseleave", () => {
    if (toast.dataset.open && toast.dataset.tone === "error") startTimer();
  });

  window.fcToast = show as FcToast;

  /** Held over a reload the caller is about to make. */
  window.fcToast.afterReload = (message) => {
    try {
      sessionStorage.setItem(CARRY_KEY, message);
    } catch (error) {
      console.error(error);
    }
  };

  try {
    const carried = sessionStorage.getItem(CARRY_KEY);
    if (carried) {
      sessionStorage.removeItem(CARRY_KEY);
      requestAnimationFrame(() => {
        show(carried);
      });
    }
  } catch (error) {
    console.error(error);
  }
};

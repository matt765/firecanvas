import type { FcDialogOptions } from "@/scripts/common/global-api";

/**
 * One dialog serves every rename and every delete on the page. The caller
 * hands over an `onConfirm` rather than being handed a value, so a request
 * that fails can report back into the open dialog instead of tearing it down
 * and losing what was typed.
 */
export const initPromptDialog = () => {
  const dialog = document.getElementById(
    "fc-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  const form = document.getElementById("fc-dialog-form") as HTMLFormElement;
  const title = document.getElementById("fc-dialog-title") as HTMLElement;
  const text = document.getElementById("fc-dialog-text") as HTMLElement;
  const field = document.getElementById("fc-dialog-field") as HTMLElement;
  const label = document.getElementById("fc-dialog-label") as HTMLLabelElement;
  const input = document.getElementById("fc-dialog-input") as HTMLInputElement;
  const inputWrap = document.getElementById(
    "fc-dialog-input-wrap",
  ) as HTMLElement;
  const select = document.getElementById(
    "fc-dialog-select",
  ) as HTMLSelectElement;
  const suffix = document.getElementById("fc-dialog-suffix") as HTMLElement;
  const paths = document.getElementById("fc-dialog-paths") as HTMLElement;
  const pathTemplate = document.getElementById(
    "fc-dialog-path-template",
  ) as HTMLTemplateElement;
  const error = document.getElementById("fc-dialog-error") as HTMLElement;
  const cancel = document.getElementById(
    "fc-dialog-cancel",
  ) as HTMLButtonElement;
  const closeButton = document.getElementById(
    "fc-dialog-close",
  ) as HTMLButtonElement;
  const confirm = document.getElementById(
    "fc-dialog-confirm",
  ) as HTMLButtonElement;
  const confirmLabel = document.getElementById(
    "fc-dialog-confirm-label",
  ) as HTMLElement;

  let options: FcDialogOptions | null = null;
  let settle: ((result: boolean) => void) | null = null;
  let busy = false;
  /**
   * Bumped whenever the dialog is closed or reopened, so work started by a
   * previous confirm cannot report into the dialog it no longer owns.
   */
  let ticket = 0;

  /** Resolves at most once: whichever of close / Escape happens first wins. */
  const finish = (result: boolean) => {
    const done = settle;
    settle = null;
    options = null;
    busy = false;
    ticket += 1;
    if (done) done(result);
  };

  /** Only work that can be called off is allowed to be walked out on. */
  const abortable = () => {
    return busy && options && typeof options.onCancel === "function";
  };

  const close = (result: boolean) => {
    if (busy && !abortable()) return;
    const done = settle;
    const stop = abortable() ? (options as FcDialogOptions).onCancel : null;
    settle = null;
    options = null;
    ticket += 1;
    if (stop) stop();
    setBusy(false);
    if (dialog.open) dialog.close();
    if (done) done(result);
  };

  const setBusy = (state: boolean) => {
    busy = state;
    cancel.disabled = state && !abortable();
    closeButton.disabled = cancel.disabled;
    /**
     * Marked rather than disabled, so the focus it holds stays in the
     * dialog; a second submit is already ignored while busy.
     */
    if (state) confirm.setAttribute("aria-disabled", "true");
    else confirm.removeAttribute("aria-disabled");
    form.setAttribute("aria-busy", state ? "true" : "false");
    /** Some of this work runs a browser of its own, so it is worth showing. */
    if (state) confirm.dataset.busy = "true";
    else delete confirm.dataset.busy;
  };

  const showError = (message: string) => {
    error.textContent = message;
    const control = options && options.choices ? select : input;
    if (message && options && options.label) {
      control.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
      select.removeAttribute("aria-invalid");
    }
  };

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy || !options) return;

    /** A choice may be empty on purpose: the root page's folder is "". */
    const chosen = Boolean(options.choices);
    const value = chosen
      ? select.value
      : options.label
        ? input.value.trim()
        : "";
    if (options.label && !chosen && !value) {
      showError("Enter a " + options.label.toLowerCase());
      input.focus();
      return;
    }

    showError("");
    setBusy(true);
    const mine = ticket;
    let failure;
    try {
      failure = options.onConfirm ? await options.onConfirm(value) : null;
    } catch (error) {
      console.error(error);
      failure = "Something went wrong";
    }
    /** Cancelled or reopened while the work ran: this answer is stale. */
    if (mine !== ticket) return;
    setBusy(false);

    if (failure) {
      showError(failure);
      if (options.label) (options.choices ? select : input).focus();
      return;
    }
    close(true);
  };

  const renderPaths = (list: { label: string; value: string }[]) => {
    paths.replaceChildren(
      ...list.map((entry) => {
        const item = pathTemplate.content.firstElementChild?.cloneNode(
          true,
        ) as HTMLElement;
        const name = item.querySelector(".path-label");
        const code = item.querySelector(".path");
        if (name) name.textContent = entry.label;
        if (code) code.textContent = entry.value;
        return item;
      }),
    );
    paths.hidden = list.length === 0;
  };

  paths.addEventListener("click", async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      ".path-copy",
    );
    if (!button || !navigator.clipboard) return;
    const code = button.closest(".path-row")?.querySelector(".path");
    try {
      await navigator.clipboard.writeText(code?.textContent || "");
      button.dataset.copied = "";
      setTimeout(() => {
        delete button.dataset.copied;
      }, 1500);
      if (window.fcToast) window.fcToast("Path copied");
    } catch (error) {
      console.error(error);
      if (window.fcToast) window.fcToast("Could not copy the path", "error");
    }
  });

  form.addEventListener("submit", submit);
  cancel.addEventListener("click", () => {
    close(false);
  });
  closeButton.addEventListener("click", () => {
    close(false);
  });

  // The panel covers the dialog box, so the dialog itself is the backdrop.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close(false);
  });

  // Escape closes the dialog without a submit, so the promise settles here.
  dialog.addEventListener("close", () => {
    finish(false);
  });

  /** Escape is handled here so a walk-out can call the work off first. */
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close(false);
  });

  window.fcDialog = {
    open: (config) => {
      if (settle) close(false);
      ticket += 1;
      options = config;

      title.textContent = config.title || "";
      text.textContent = config.text || "";
      text.hidden = !config.text;
      renderPaths(config.paths || []);

      field.hidden = !config.label;
      label.textContent = config.label || "";
      label.htmlFor = config.choices ? select.id : input.id;
      inputWrap.hidden = Boolean(config.choices);
      select.hidden = !config.choices;
      select.replaceChildren(
        ...(config.choices || []).map((choice) => {
          const option = document.createElement("option");
          option.value = choice.value;
          option.textContent = choice.label;
          return option;
        }),
      );
      if (config.choices) select.value = config.value || "";
      input.maxLength =
        (config.maxLength as number) > 0 ? (config.maxLength as number) : 96;
      input.value = config.value || "";
      suffix.textContent = config.suffix || "";
      suffix.hidden = !config.suffix;

      showError("");
      /** A notice has nothing to decline, so only the way out is offered. */
      const notice = config.dismissOnly === true;
      cancel.hidden = notice;
      confirmLabel.textContent =
        config.confirmLabel || (notice ? "Close" : "OK");
      confirm.classList.toggle("danger", config.danger === true);
      confirm.classList.toggle("primary", config.danger !== true);
      dialog.toggleAttribute("data-wide", config.wide === true);
      setBusy(false);

      dialog.showModal();
      if (config.choices) {
        select.focus();
      } else if (config.label) {
        input.focus();
        input.select();
      } else if (config.danger === true && !notice) {
        cancel.focus();
      } else {
        confirm.focus();
      }

      return new Promise((resolve) => {
        settle = resolve;
      });
    },
  };
};

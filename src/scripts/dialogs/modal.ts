import { initModalDrag } from "@/scripts/dialogs/modal-drag";

/**
 * Wires every dialog the Modal component renders. A click on the backdrop
 * closes a dismissible dialog; anything marked `data-modal-close` closes it.
 */
export const initModals = () => {
  document
    .querySelectorAll<HTMLDialogElement>("dialog.fc-modal")
    .forEach((dialog) => {
      initModalDrag(dialog);
      dialog.addEventListener("click", (event) => {
        const target = event.target as Element;
        const backdrop =
          target === dialog && dialog.hasAttribute("data-modal-dismissible");
        if (backdrop || target.closest("[data-modal-close]")) {
          dialog.close();
        }
      });
    });
};

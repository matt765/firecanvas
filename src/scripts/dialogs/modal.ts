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
      /**
       * Text selected with the mouse may be let go of outside the dialog, and
       * the browser reports that as a click on the backdrop. Caught first, so
       * it never reaches a dialog that handles its backdrop on its own.
       */
      let pressedOutside = false;
      dialog.addEventListener(
        "pointerdown",
        (event) => {
          pressedOutside = event.target === dialog;
        },
        true,
      );
      dialog.addEventListener(
        "click",
        (event) => {
          if (event.target === dialog && !pressedOutside) {
            event.stopImmediatePropagation();
          }
        },
        true,
      );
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

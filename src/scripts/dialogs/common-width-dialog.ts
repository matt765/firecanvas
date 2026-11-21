import { closeVariantMenu } from "@/scripts/canvas/menus";
import { setCommonWidth } from "@/scripts/canvas/widths";
import { initRadioTabbing } from "@/scripts/dialogs/radio-tabbing";

// === one width for every variant ===

export const initCommonWidthDialog = (
  applyWidth: (width: number) => Promise<void> = setCommonWidth,
) => {
  const btnCommonWidth = document.getElementById("view-common-width");
  const commonWidthDialog = document.getElementById(
    "common-width-dialog",
  ) as HTMLDialogElement | null;
  const commonWidthForm = document.getElementById(
    "common-width-form",
  ) as HTMLFormElement | null;
  const commonWidthConfirm = document.getElementById(
    "common-width-confirm",
  ) as HTMLButtonElement | null;
  const commonWidthCancel = document.getElementById("common-width-cancel");

  const pickedCommonWidth = () => {
    return commonWidthForm
      ? commonWidthForm.querySelector<HTMLInputElement>(
          'input[name="common-width"]:checked',
        )
      : null;
  };

  if (
    commonWidthDialog &&
    commonWidthForm &&
    commonWidthConfirm &&
    typeof commonWidthDialog.showModal === "function"
  ) {
    const widthGroup = commonWidthForm.querySelector('[role="radiogroup"]');
    if (widthGroup) initRadioTabbing(widthGroup);

    commonWidthForm.addEventListener("change", () => {
      commonWidthConfirm.disabled = !pickedCommonWidth();
    });

    commonWidthForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const picked = pickedCommonWidth();
      if (!picked) return;
      commonWidthDialog.close();
      applyWidth(parseInt(picked.value, 10));
    });

    // The panel covers the dialog box, so the dialog itself is the backdrop.
    commonWidthDialog.addEventListener("click", (event) => {
      if (event.target === commonWidthDialog) commonWidthDialog.close();
    });

    if (commonWidthCancel) {
      commonWidthCancel.addEventListener("click", () => {
        commonWidthDialog.close();
      });
    }

    if (btnCommonWidth) {
      btnCommonWidth.addEventListener("click", () => {
        closeVariantMenu();
        commonWidthForm.reset();
        commonWidthConfirm.disabled = true;
        commonWidthDialog.showModal();
      });
    }
  }
};

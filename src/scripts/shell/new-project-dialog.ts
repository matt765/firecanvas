import { apiErrorMessage, apiFetch } from "@/scripts/common/api";
import { initRadioTabbing } from "@/scripts/dialogs/radio-tabbing";

export const initNewProjectDialog = () => {
  const dialog = document.getElementById(
    "new-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  document.querySelectorAll("[data-new-project]").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      dialog.showModal();
    });
  });

  const cancel = dialog.querySelector(".cancel");
  if (cancel) {
    cancel.addEventListener("click", (event) => {
      event.preventDefault();
      dialog.close();
    });
  }

  /**
   * Creating a project keeps the user where they are: the list picks the
   * new card up from the event, and entering it is left to them.
   */
  const form = dialog.querySelector("form");
  if (!form) return;
  const layoutGroup = form.querySelector('[role="radiogroup"]');
  if (layoutGroup) initRadioTabbing(layoutGroup);
  const error = form.querySelector(".error");
  const submit = form.querySelector('button[type="submit"]');
  const nameInput = form.querySelector<HTMLInputElement>('input[name="name"]');
  let busy = false;

  const setBusy = (state: boolean) => {
    busy = state;
    if (submit) {
      if (state) submit.setAttribute("aria-disabled", "true");
      else submit.removeAttribute("aria-disabled");
    }
    form.setAttribute("aria-busy", state ? "true" : "false");
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    if (error) error.textContent = "";
    if (nameInput) nameInput.removeAttribute("aria-invalid");

    try {
      const response = await apiFetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form),
      });
      if (!response.ok) {
        const message = await response.text();
        if (error) {
          error.textContent =
            message || "Request failed (" + response.status + ")";
        }
        if (nameInput) {
          nameInput.setAttribute("aria-invalid", "true");
          nameInput.focus();
        }
        return;
      }
      const result = await response.json();
      dialog.close();
      form.reset();
      /** A page that reloads to show the project announces it itself. */
      const announced = !document.dispatchEvent(
        new CustomEvent("firecanvas:project-created", {
          detail: { slug: result.slug },
          cancelable: true,
        }),
      );
      if (!announced && window.fcToast) {
        window.fcToast("Project created");
      }
    } catch (failure) {
      console.error(failure);
      if (error) error.textContent = apiErrorMessage(failure);
    } finally {
      setBusy(false);
    }
  });

  dialog.addEventListener("close", () => {
    if (error) error.textContent = "";
    if (nameInput) nameInput.removeAttribute("aria-invalid");
  });
};

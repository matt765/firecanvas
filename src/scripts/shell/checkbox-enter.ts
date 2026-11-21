/**
 * Enter toggles any checkbox instead of submitting its form, in Astro and
 * React alike. `click()` is what fires `change` and React's `onChange`.
 */
export const initCheckboxEnter = () => {
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter") return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const checkbox = event.target;
      if (!(checkbox instanceof HTMLInputElement)) return;
      if (checkbox.type !== "checkbox") return;

      event.preventDefault();
      if (event.repeat || checkbox.disabled) return;
      checkbox.click();
    },
    true,
  );
};

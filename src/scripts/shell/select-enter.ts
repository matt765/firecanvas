const isOpen = (select: HTMLSelectElement) =>
  CSS.supports("selector(:open)") && select.matches(":open");

/**
 * Enter opens any dropdown select instead of submitting its form, in Astro and
 * React alike. An open picker is left alone: the browser picks the highlighted
 * option and closes it.
 */
export const initSelectEnter = () => {
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter") return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const select = event.target;
      if (!(select instanceof HTMLSelectElement)) return;
      if (select.multiple || select.size > 1 || isOpen(select)) return;

      event.preventDefault();
      if (event.repeat) return;
      try {
        select.showPicker();
      } catch (failure) {
        console.error(failure);
      }
    },
    true,
  );
};

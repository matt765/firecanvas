import { settingsDefaults } from "@/utils/settings-defaults";

/** Under the system choice the page follows the system as it changes. */
export const initSystemTheme = () => {
  const root = document.documentElement;
  matchMedia("(prefers-color-scheme: light)").addEventListener(
    "change",
    (event) => {
      try {
        const theme =
          localStorage.getItem("firecanvas.theme") || settingsDefaults().theme;
        if (theme !== "system") return;
      } catch (error) {
        console.error(error);
        return;
      }
      root.classList.add("theme-switching");
      if (event.matches) root.dataset.theme = "light";
      else delete root.dataset.theme;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.remove("theme-switching");
        });
      });
    },
  );
};

export const initThemeToggle = () => {
  const buttons = document.querySelectorAll<HTMLElement>("[data-theme-toggle]");
  if (!buttons.length) return;

  const KEY = "firecanvas.theme";
  const root = document.documentElement;

  const render = (theme: string) => {
    const label =
      theme === "light" ? "Switch to dark theme" : "Switch to light theme";
    buttons.forEach((button) => {
      const bubble = button.closest(".tooltip")?.querySelector(".bubble");
      if (bubble) bubble.textContent = label;
      const name = button.querySelector(".sr-only");
      if (name) name.textContent = label;
    });
  };

  /**
   * Every transitioned colour would animate at once on a theme change,
   * which reads as a flash rather than a switch. Transitions are muted
   * for the two frames it takes the new values to paint.
   */
  const apply = (theme: string) => {
    root.classList.add("theme-switching");

    if (theme === "light") root.dataset.theme = "light";
    else delete root.dataset.theme;

    try {
      localStorage.setItem(KEY, theme);
    } catch (error) {
      console.error(error);
    }

    render(theme);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove("theme-switching");
      });
    });
  };

  render(root.dataset.theme === "light" ? "light" : "dark");

  /** The settings drawer switches the theme too; the label follows it. */
  new MutationObserver(() => {
    render(root.dataset.theme === "light" ? "light" : "dark");
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      apply(root.dataset.theme === "light" ? "dark" : "light");
    });
  });
};

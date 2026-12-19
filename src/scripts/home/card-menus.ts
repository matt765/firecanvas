import { onPageScroll } from "@/scripts/shell/page-scroller";

/**
 * A popover paints in the top layer, so its box is placed against the
 * button by hand; the width is pinned in CSS to keep the maths simple.
 */
const MENU_WIDTH = 192;
const MENU_GAP = 6;

export const createCardMenus = (list: HTMLElement) => {
  const placeMenu = (button: Element) => {
    const menu = document.getElementById(
      button.getAttribute("popovertarget") as string,
    );
    if (!menu) return;
    menu.addEventListener("beforetoggle", (event) => {
      if ((event as ToggleEvent).newState !== "open") return;
      const box = button.getBoundingClientRect();
      menu.style.display = "flex";
      menu.style.flexDirection = "column";
      menu.style.visibility = "hidden";
      const height = menu.offsetHeight;
      menu.style.removeProperty("display");
      menu.style.removeProperty("flex-direction");
      menu.style.removeProperty("visibility");
      const below = box.bottom + MENU_GAP;
      const limit = document.documentElement.clientHeight - MENU_GAP;
      let top = below;
      if (below + height > limit) {
        const above = box.top - MENU_GAP - height;
        top = above >= MENU_GAP ? above : Math.max(MENU_GAP, limit - height);
      }
      menu.style.top = top + "px";
      menu.style.left =
        Math.min(
          Math.max(MENU_GAP, box.right - MENU_WIDTH),
          document.documentElement.clientWidth - MENU_WIDTH - MENU_GAP,
        ) + "px";
    });
  };

  list.querySelectorAll(".card-menu-btn").forEach(placeMenu);

  const closeMenus = () => {
    list
      .querySelectorAll<HTMLElement>(".card-menu:popover-open")
      .forEach((menu) => {
        menu.hidePopover();
      });
  };

  onPageScroll(closeMenus);
  window.addEventListener("resize", closeMenus);

  return { placeMenu };
};

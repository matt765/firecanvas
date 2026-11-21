export const initPagination = () => {
  const nav = document.getElementById("pagination");
  if (!nav) return;
  const list = nav.querySelector(".pages") as HTMLElement;
  const prev = nav.querySelector('[data-step="-1"]') as HTMLButtonElement;
  const next = nav.querySelector('[data-step="1"]') as HTMLButtonElement;
  const pager = nav.querySelector(".pager") as HTMLElement;
  const perRowWrap = nav.querySelector(".per-row-wrap") as HTMLElement;
  let current = 1;

  /** Built by hand, so the scoped styles' attributes are copied over. */
  const scoped = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    from: Element,
  ) => {
    const element = document.createElement(tag);
    from.getAttributeNames().forEach((name) => {
      if (name.indexOf("data-astro-cid-") === 0) element.setAttribute(name, "");
    });
    return element;
  };

  /**
   * First, last and the current page with its neighbours, gaps marked with
   * null. Always seven slots once there are more than seven pages, so the
   * bar keeps its width while paging through.
   */
  const items = (page: number, pages: number) => {
    const out: (number | null)[] = [];
    if (pages <= 7) {
      for (let i = 1; i <= pages; i++) out.push(i);
      return out;
    }
    const start = Math.max(2, Math.min(page - 1, pages - 4));
    const end = Math.min(pages - 1, Math.max(page + 1, 5));
    out.push(1);
    if (start > 2) out.push(null);
    for (let i = start; i <= end; i++) out.push(i);
    if (end < pages - 1) out.push(null);
    out.push(pages);
    return out;
  };

  const render = (page: number, pages: number, arrangeable = false) => {
    current = page;
    pager.hidden = pages <= 1;
    perRowWrap.hidden = !arrangeable;
    nav.hidden = pages <= 1 && !arrangeable;
    prev.disabled = page <= 1;
    next.disabled = page >= pages;

    list.replaceChildren();
    items(page, pages).forEach((item) => {
      const entry = scoped("li", list);
      if (item === null) {
        const gap = scoped("span", list);
        gap.className = "gap";
        gap.textContent = "…";
        gap.setAttribute("aria-hidden", "true");
        entry.appendChild(gap);
      } else {
        const button = scoped("button", prev);
        button.type = "button";
        button.className = "page";
        button.dataset.page = String(item);
        button.textContent = String(item);
        button.setAttribute("aria-label", "Page " + item);
        if (item === page) button.setAttribute("aria-current", "page");
        entry.appendChild(button);
      }
      list.appendChild(entry);
    });
  };

  nav.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (!button || button.disabled) return;
    if (!button.dataset.page && !button.dataset.step) return;
    const page = button.dataset.page
      ? Number(button.dataset.page)
      : current + Number(button.dataset.step);
    if (page === current) return;
    nav.dispatchEvent(
      new CustomEvent("firecanvas:page-select", { detail: { page: page } }),
    );

    /** A replaced or disabled button drops focus; it lands on the current page. */
    const focused = document.activeElement as HTMLButtonElement | null;
    if (!nav.contains(focused) || (focused as HTMLButtonElement).disabled) {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (active) active.focus({ preventScroll: true });
    }
  });

  window.fcPagination = { render: render };
};

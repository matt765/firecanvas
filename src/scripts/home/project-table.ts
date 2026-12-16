/**
 * The head of the table view: a click on a column sorts by it through the
 * sort select, and a second click turns the order round.
 */
export const initProjectTable = (sort: HTMLSelectElement | null) => {
  const head = document.getElementById("table-head");
  if (!head) return;

  const markSorted = () => {
    const mode = sort ? sort.value : "";
    head
      .querySelectorAll<HTMLElement>("button.table-head-cell")
      .forEach((cell) => {
        const { asc, desc } = cell.dataset;
        const first = cell.dataset.first === "desc" ? desc : asc;
        if (mode === first) cell.dataset.sorted = "first";
        else if (mode === asc || mode === desc) cell.dataset.sorted = "second";
        else delete cell.dataset.sorted;
      });
  };

  head.addEventListener("click", (event) => {
    const cell = (event.target as Element).closest<HTMLElement>(
      "button.table-head-cell",
    );
    if (!cell || !sort) return;
    const { asc, desc } = cell.dataset;
    const first = cell.dataset.first === "desc" ? desc : asc;
    const second = first === asc ? desc : asc;
    const next = sort.value === first ? second : first;
    if (!next) return;
    sort.value = next;
    sort.dispatchEvent(new Event("change"));
  });

  if (sort) sort.addEventListener("change", markSorted);
  document.addEventListener("firecanvas:sort-shown", markSorted);
  markSorted();
};

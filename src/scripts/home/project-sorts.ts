export interface SortChoice {
  value: string;
  label: string;
}

/**
 * A choice written `<field>-<asc|desc>` sorts by that `data-` field of the
 * card; the older single-word values keep their own rules in `applySort`.
 */
export const GRID_SORTS: SortChoice[] = [
  { value: "recent", label: "Recently updated" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A-Z" },
  { value: "variants", label: "Most variants" },
  { value: "custom", label: "Custom order" },
];

export const TABLE_SORTS: SortChoice[] = [
  { value: "recent", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A-Z" },
  { value: "name-desc", label: "Name Z-A" },
  { value: "variants", label: "Most variants" },
  { value: "count-asc", label: "Fewest variants" },
  { value: "pages-desc", label: "Most pages" },
  { value: "pages-asc", label: "Fewest pages" },
  { value: "layout-asc", label: "View mode A-Z" },
  { value: "layout-desc", label: "View mode Z-A" },
  { value: "device-asc", label: "Device: mobile first" },
  { value: "device-desc", label: "Device: desktop first" },
  { value: "custom", label: "Custom order" },
];

export const DEFAULT_SORT = "recent";

export const sortsFor = (view: string) =>
  view === "list" ? TABLE_SORTS : GRID_SORTS;

export interface TableColumn {
  id: string;
  label: string;
  /** The choices a click on the head picks, `first` on the first click. */
  sort: { asc: string; desc: string; first: "asc" | "desc" };
}

/** In the order shown; the project column also holds the preview. */
export const TABLE_COLUMNS: TableColumn[] = [
  {
    id: "name",
    label: "Project",
    sort: { asc: "name", desc: "name-desc", first: "asc" },
  },
  {
    id: "layout",
    label: "View mode",
    sort: { asc: "layout-asc", desc: "layout-desc", first: "asc" },
  },
  {
    id: "variants",
    label: "Variants",
    sort: { asc: "count-asc", desc: "variants", first: "desc" },
  },
  {
    id: "pages",
    label: "Pages",
    sort: { asc: "pages-asc", desc: "pages-desc", first: "desc" },
  },
  {
    id: "device",
    label: "Device",
    sort: { asc: "device-asc", desc: "device-desc", first: "asc" },
  },
  {
    id: "created",
    label: "Created",
    sort: { asc: "oldest", desc: "created-desc", first: "desc" },
  },
  {
    id: "updated",
    label: "Updated",
    sort: { asc: "updated-asc", desc: "recent", first: "desc" },
  },
];

export const TABLE_SORT_KEY = "firecanvas.projectTableSort";

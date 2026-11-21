import { readProjectData } from "@/scripts/canvas/project-data";

const { slug, page } = readProjectData();

/**
 * Tiles are keyed by file name, and two pages may hold the same one, so
 * free placement's places and the heights are kept per page. The root page keeps its
 * old keys, so turning pages on loses nothing.
 */
export const PAGE_KEY_SUFFIX = page ? "/" + page : "";

/**
 * The canvas keeps `firecanvas.<kind>.<slug>`, page keys with `/<page>` after
 * it. A rename carries them to the new slug, a delete (no `to`) drops them,
 * and whatever the target slug held before is cleared first.
 */
const PROJECT_KEY_KINDS = [
  "view",
  "layout",
  "sizes",
  "iframeMode",
  "iframeHeight",
  "cropScrollbar",
];

export const moveProjectKeys = (from: string, to?: string) => {
  if (from === to) return;
  try {
    const keys: (string | null)[] = [];
    for (let i = 0; i < localStorage.length; i++)
      keys.push(localStorage.key(i));
    PROJECT_KEY_KINDS.forEach((kind) => {
      const prefix = "firecanvas." + kind + ".";
      const ownedBy = (key: string, owner: string) =>
        key.indexOf(prefix + owner) === 0 &&
        (key.length === (prefix + owner).length ||
          key.charAt((prefix + owner).length) === "/");
      keys.forEach((key) => {
        if (key && to && ownedBy(key, to)) localStorage.removeItem(key);
      });
      keys.forEach((key) => {
        if (!key || !ownedBy(key, from)) return;
        const value = localStorage.getItem(key);
        if (to && value !== null) {
          localStorage.setItem(
            prefix + to + key.slice((prefix + from).length),
            value,
          );
        }
        localStorage.removeItem(key);
      });
    });
  } catch (error) {
    console.error(error);
  }
};

/** A new page under a deleted page's name must not inherit its places and heights. */
export const dropPageKeys = (dir: string) => {
  try {
    ["layout", "sizes"].forEach((kind) => {
      localStorage.removeItem("firecanvas." + kind + "." + slug + "/" + dir);
    });
  } catch (error) {
    console.error(error);
  }
};

/** The home page's custom order is keyed by slug, which a rename changes. */
export const keepOrderPlace = (nextSlug: string) => {
  try {
    const key = "firecanvas.projectOrder";
    const order = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(order)) return;
    const at = order.indexOf(slug);
    if (at === -1) return;
    order[at] = nextSlug;
    localStorage.setItem(key, JSON.stringify(order));
  } catch (error) {
    console.error(error);
  }
};

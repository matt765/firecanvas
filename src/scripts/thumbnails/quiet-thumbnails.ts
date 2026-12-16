/**
 * A rename or a duplicate reloads the list and draws the project's picture
 * again under its new slug. The reader asked for the change, not for a
 * picture, so that one is drawn without the progress toast.
 */
const QUIET_KEY = "firecanvas.quietThumbnails";

export const quietThumbnail = (slug: string): void => {
  try {
    const known: unknown = JSON.parse(
      sessionStorage.getItem(QUIET_KEY) ?? "[]",
    );
    const list = Array.isArray(known) ? known : [];
    sessionStorage.setItem(QUIET_KEY, JSON.stringify([...list, slug]));
  } catch (error) {
    console.error(error);
  }
};

/** Read once per page: the mark is for the reload that follows it. */
export const takeQuietThumbnails = (): Set<string> => {
  try {
    const known: unknown = JSON.parse(
      sessionStorage.getItem(QUIET_KEY) ?? "[]",
    );
    sessionStorage.removeItem(QUIET_KEY);
    return new Set(
      Array.isArray(known)
        ? known.filter((slug): slug is string => typeof slug === "string")
        : [],
    );
  } catch (error) {
    console.error(error);
    return new Set();
  }
};

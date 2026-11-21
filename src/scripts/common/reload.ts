const KEEP_PLACE_KEY = "firecanvas.keepPlace";

/**
 * The browser reports this and the F5 key as the same kind of navigation, so
 * a reload made by the app leaves a mark for the next page to tell them apart.
 */
export const reloadKeepingPlace = () => {
  try {
    sessionStorage.setItem(KEEP_PLACE_KEY, "1");
  } catch (error) {
    console.error(error);
  }
  location.reload();
};

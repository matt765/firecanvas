/**
 * A browser scrolls only as far as the focused element itself needs, and
 * Firefox leaves a half-hidden one where it is, so its focus ring - or the
 * card that carries it - ends up cut by a scrolling list or under the sticky
 * header. Only a focus the browser shows is followed: a click lands in view.
 */
export const revealFocused = (
  target: HTMLElement,
  whole?: HTMLElement | null,
) => {
  if (!target.matches(":focus-visible")) return;
  (whole || target).scrollIntoView({ block: "nearest", inline: "nearest" });
};

export const keepFocusInView = (
  container: HTMLElement,
  wholeOf?: (target: HTMLElement) => HTMLElement | null,
) => {
  container.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement;
    revealFocused(target, wholeOf ? wholeOf(target) : null);
  });
};

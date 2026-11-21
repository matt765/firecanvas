/**
 * A native radio group is one Tab stop, so an unchecked option could only be
 * reached with arrow keys. Here Tab walks every option in order and Enter on
 * an unchecked one picks it rather than submitting the form.
 */
export const initRadioTabbing = (group: Element) => {
  const radios = Array.from(
    group.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
  );

  group.addEventListener("keydown", (event) => {
    const { key, shiftKey, ctrlKey, metaKey, altKey, target } =
      event as KeyboardEvent;
    if (ctrlKey || metaKey || altKey) return;
    const radio = target as HTMLInputElement;
    if (key === "Enter" && !radio.checked) {
      event.preventDefault();
      radio.click();
      return;
    }
    if (key !== "Tab") return;
    const next = radios[radios.indexOf(radio) + (shiftKey ? -1 : 1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
  });

  /** The browser lands on the checked option; start from the edge instead. */
  group.addEventListener("focusin", (event) => {
    const { relatedTarget, target } = event as FocusEvent;
    const radio = target as HTMLInputElement;
    if (!(relatedTarget instanceof Node) || group.contains(relatedTarget)) {
      return;
    }
    if (!radio.matches(":focus-visible")) return;
    const forward =
      relatedTarget.compareDocumentPosition(radio) &
      Node.DOCUMENT_POSITION_FOLLOWING;
    const edge = forward ? radios[0] : radios[radios.length - 1];
    if (edge && edge !== radio) edge.focus();
  });
};

# Interaction states

> Adapted from: Open Design (Apache-2.0) `craft/state-coverage.md` and interaction craft · refero_skill (MIT) `references/craft-details.md` · WCAG 2.2; Popover and dialog behaviour per MDN.

The most reliable failure in generated UI is shipping only the populated, resting state.

## Every interactive element has eight

| State    | Treatment                                                          |
| -------- | ------------------------------------------------------------------ |
| Default  | base                                                               |
| Hover    | subtle shift - colour, elevation, 1-2px move. Pointer devices only |
| Focus    | visible ring via `:focus-visible`                                  |
| Active   | pressed: `scale(0.98)` or a 1px drop                               |
| Disabled | reduced contrast, `cursor: not-allowed`, no hover                  |
| Loading  | spinner or skeleton in place, control locked                       |
| Error    | colour **plus** an icon or text - never colour alone               |
| Success  | confirmation that does not rely on colour alone                    |

Hover without focus is the classic miss. Keyboard users never see hover.

## Focus rings

```css
.button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
```

Never `outline: none` without a replacement. Ring contrast at least 3:1 against both the
element and its surroundings, 2px thick, offset rather than inside. Use `:focus-within` to
highlight a compound control - a search field with an icon - when any child has focus.
Windows high-contrast mode strips `box-shadow`, so a focus ring built only from shadow
disappears: keep an `outline` in the stack.

## Every data surface needs five states

Loading, empty, error, populated, and the edge case. Design them, do not assume them.

- **Loading.** Nothing under 300ms. Skeleton matched to the real layout from 300ms to 2s.
  Labelled progress past 2s ("Loading payments…"). Never an indefinite spinner: after
  ~30s offer cancel, after 60s stop and show an error with retry.
- **Empty.** Never a bare "No data". Headline, one sentence explaining what will appear
  here, one primary action. First-use empty is the onboarding moment; no-results empty
  echoes the query and offers a way out.
- **Error.** What happened, why if knowable, what to do now - plus a retry that actually
  retries. Keep the user's input. An error is never collapsed into the empty state.
- **Edge.** Long strings, missing optional fields, 10,000 rows, a one-character query.
  Decide what wraps, truncates or scrolls before the content decides for you.

## Overlays

- Use `<dialog>` with `showModal()` for modals: focus trap, Escape and the top layer come
  for free. Mark the rest of the page `inert` if you build your own.
- Use the Popover API (`popover` + `popovertarget`) for menus, dropdowns and tooltips: it
  renders in the top layer, so `overflow: hidden` on an ancestor cannot clip it and there
  is no z-index war.
- A dropdown positioned `absolute` inside a scrolling or clipped ancestor is the single
  most common generated-UI bug. `position: fixed`, the top layer, or CSS anchor
  positioning solve it.
- `overscroll-behavior: contain` on modals and drawers so the page behind does not scroll.

## Destructive actions

Undo beats confirmation. Remove the item, show a toast with a real undo for 5-10 seconds,
commit after. Keep a confirmation dialog for the irreversible ones - deleting an account,
sending to a customer - and name the action in the button: "Delete project", not "Yes".

## Keyboard

Everything reachable with Tab, in the order it reads. Arrow keys move inside a component
(tabs, menus, radio groups) with roving `tabindex`; Tab moves between components. Escape
closes overlays and returns focus to the trigger. Skip link to the main content as the
first focusable element. Never a positive `tabindex`.

# Operate - apps, dashboards, tools

> Adapted from: Impeccable (Apache-2.0) `operate.md`, v4.3.1 · Open Design (Apache-2.0) `craft/state-coverage.md` · patterns restated from GitHub Primer (saving, degraded states) and IBM Carbon (data tables).

The user is in a task. The tool should disappear into it.

## The slop test is different here

Not "would someone say AI made this" - familiarity is a feature. The test is whether
someone fluent in the category's best tools would trust this interface immediately, or
pause at every subtly-off component. The failure mode is strangeness without purpose:
over-decorated buttons, mismatched controls, display type in labels, invented affordances
for standard tasks.

## Typography and colour

- One family is usually right. A well-tuned sans carries headings, labels, body and data.
  System stacks are a legitimate choice.
- Fixed rem scale, ratio 1.125-1.2. Fluid clamp headings belong on marketing pages, not in
  a sidebar.
- `tabular-nums` everywhere numbers change in place or stack in a column.
- Restrained colour is the floor. The accent marks the primary action, the current
  selection and state - never decoration. A second neutral layer separates sidebars and
  toolbars from the content surface.
- A full semantic set - hover, focus, active, disabled, selected, loading, error, warning,
  success, info - defined once and used consistently.

## Density is the feature

Information per screen should match how often the surface is used and how complex the
decision is. A daily tool earns density; a once-a-quarter settings page does not. Rows of
airy cards where a table belongs is the most common miss.

**Tables.** Same row height for header and body. Sort and filter state visible and
persistent. Sticky header on long lists. Selecting rows raises a bulk action bar and
disables per-row actions. Numbers right-aligned and tabular. Truncate with a tooltip, never
with a mid-word cut. On narrow widths, a table becomes labelled rows, not a horizontal
scroll of nothing.

## Saving and destructive work

- Pick one model per surface: explicit save for forms, autosave for toggles. Never mix
  both in one form.
- Never disable the save button to signal "not finished" - show the errors.
- Label it "Save changes", not "Done".
- Undo beats confirmation for anything reversible; confirmation dialogs are for the
  irreversible, and they name the action in the button.

## Navigation

Standard patterns are affordances, not a lack of imagination: top bar plus side nav,
breadcrumbs, tabs, a command palette. Mark the current location. Keep the same vocabulary
on every screen - if the save button looks different in two places, one of them is wrong.

## States, again

Loading, empty, error, populated and edge are required on every list, table, card and
panel. Skeletons matched to the real layout beat a spinner in the middle of the content.
Empty states teach the interface rather than announcing "No data". When one section fails,
degrade that section with a retry and leave the rest of the page working; a full-page error
is for when the page's main job is gone. Cap error messages at around five per screen, and
never render "undefined" to a user.

## Motion

150-250ms on most transitions, and nothing choreographed on load. Motion here conveys
state - a panel opening, a row committing, a value updating - and nothing else.

## Check

- A category-fluent user could operate it without reading a tooltip.
- Every component vocabulary is consistent across screens.
- Table, list and panel each have all five states drawn.
- Keyboard reaches every action; the current location is always visible.

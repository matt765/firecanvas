# Mobile screens

> Adapted from: conventions restated from Apple Human Interface Guidelines (iOS 26 materials, tab bars, layout) and Material Design 3 · Impeccable (Apache-2.0) native notes, v4.3.1 · touch research from Steven Hoober via UXmatters.

A phone screen is not a website made narrow. Design it at device size - 393×852 is a
reasonable default - and let the platform's conventions do the work they already do.

The variant is the app's screen and nothing else: tagged `mobile` (see `AGENTS.md`), the
app's own background edge to edge, no drawn phone around it and no page, headline or copy
beside it. A device frame or a presentation stage is made only when the user asks for one.

## Status bar and safe areas

- The screen carries the system context a screenshot has: a status bar at the top and a
  home indicator at the bottom. A phone app with no status bar reads as a web page. These
  belong to the screen; the device body, bezel and Dynamic Island do not.
- The content may run past one screen - the page grows and the canvas shows it whole.
  Keep the tab bar at the bottom with `position: sticky; bottom: 0`, never a fixed-height
  screen with `overflow: hidden`.
- Reserve the insets: `padding-bottom: env(safe-area-inset-bottom)` and friends, with
  `viewport-fit=cover` in the viewport meta.
- Use `100dvh`, not `100vh` - the browser chrome moves.

## Navigation

- Bottom tab bar, three to five destinations, labels one word each, the active one marked
  by colour **and** weight or fill. It is navigation, not a place for actions.
- A search tab, when it exists, goes last.
- Primary action: a floating button on Android, a toolbar action or a prominent inline
  button on iOS. Do not put a floating action button on an iOS mockup.
- Back is top-left on iOS, and the system gesture on Android - do not invent a third.
- Modal sheets slide from the bottom, with a grabber; full-screen covers are for tasks
  the user must finish or cancel.

## Touch

- Targets 44×44pt on iOS, 48×48dp on Android, with 8px between adjacent ones.
- People aim at the middle of the screen and change grip constantly. Put the most frequent
  actions in the lower half; put destructive ones away from them.
- Never rely on hover - `@media (hover: hover)` guards any hover styling.
- Gestures need a visible alternative: swipe-to-delete also gets a menu item.
- `touch-action: manipulation` removes the legacy tap delay.

## Type and density

- Body 16-17px, nothing below 12px. Headlines scale down, not up: a 72px display on a
  393px screen is a web layout in disguise.
- One column. Two columns only for a gallery or a chip row.
- Line length takes care of itself; vertical rhythm does not - group with space, not with a
  card around every row.
- Let the screen breathe: 20-24px side margins, 32-48px between groups, and one hero
  element per screen (a balance, a photo, today's goal) set large - 40-64px for a figure.
  Show fewer rows and give them room rather than fitting everything above the fold.
- The screen has one clear visual - an illustration, a map, a chart, a photograph, one
  large number - and finished components with real data, states and icons, not a bare
  list of rows.
- Lists over grids for scanning; a grid needs images that carry meaning.

## Platform surfaces

- iOS 26 puts navigation chrome in a translucent "Liquid Glass" layer that floats above
  scrolling content: use it for bars and controls, never for the content layer, and never
  glass on glass. Over a busy background, add a dimming layer (around 35% opacity) so text
  keeps its contrast.
- Material 3 Expressive uses shape, colour and spring motion for emphasis - but Google's
  own research is blunt that expression never beats basic function: keep the
  conventional pattern where the task is conventional.
- Respect system settings: dynamic type, reduce motion, reduce transparency, dark mode.

## Check

- Nothing sits under the status bar or the home indicator.
- Every target passes 44pt with real spacing between them.
- The screen works one-handed for its primary action.
- It looks like an app for its platform, not like a responsive website in a phone frame.
- The file is the screen alone: no drawn device, no stage, no copy around it.

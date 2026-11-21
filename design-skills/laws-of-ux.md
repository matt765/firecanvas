# Laws of UX

> Source: Open Design (Apache-2.0) `craft/laws-of-ux.md`, distilled to the directives. The underlying research is named so you can check it; the histories and folklore corrections are not repeated here.

What to compose, as opposed to how to render it. Every line below is a decision you make
before writing markup.

## Choice

- **Hick's law.** Decision time grows with the number of equivalent options. Show 3-5
  primary options; put the rest behind progressive disclosure, and mark the recommended one.
- **Choice overload** (Iyengar & Lepper 2000). Pricing: 3-4 tiers, exactly one marked as
  recommended. Product grids: 6-9 items above the fold. Settings: at most 5 named groups.
- **Anchoring** (Tversky & Kahneman 1974). The first number reframes every later one. Put
  the tier you want compared first, and show annual savings as a concrete amount, not only
  a percentage.
- **Pareto.** Two or three actions carry the dominant journey. Give them the visual weight
  and demote the long tail to menus and footers.

## Attention and memory

- **Miller / Cowan.** Working memory holds about four items reliably. Chunk: a settings
  page of five named groups beats one flat list of thirty toggles.
- **Serial position.** People remember the first and last items. Anchor the important
  navigation at the ends, utilities in the middle.
- **Von Restorff.** The one element that differs is the one remembered. Make the
  recommended tier, the active nav item and the warning visually distinct - and pair the
  contrast with a non-colour signal.
- **Selective attention.** People filter anything that looks like an advert. Reserve the
  strongest contrast on a screen for the one action that matters; repeated attention-grabs
  train blindness.
- **Peak-end.** The peak and the ending dominate the memory of a flow. Spend the
  celebration at the end of onboarding, not in the middle.
- **Zeigarnik / goal gradient.** Visible progress pulls people to finish - but only show
  progress that is real. Fabricated "you're 60% done" is a dark pattern.

## Speed and effort

- **Fitts's law.** Bigger and closer is faster, and spacing between adjacent targets
  matters as much as size. Put high-frequency controls in the thumb arc on mobile.
- **Doherty threshold.** Under ~400ms feels instant; past a second, attention breaks. Show
  nothing under 300ms, a skeleton from 300ms to 2s, labelled progress past that.
- **Tesler's law.** Complexity is conserved. The choice is where it lives - in the system,
  the interface or the user. Where it reaches the user, meet it with smart defaults and
  contextual help at the exact step.
- **Postel's law.** Accept input in whatever shape people naturally write it - phone
  numbers with or without spaces, dates in mixed formats - normalise internally, and emit
  one consistent format.

## Expectation

- **Jakob's law.** People spend most of their time on other sites. Cart icons, nav
  placement, the settings gear and the primary action in the top right are conventions;
  novelty there must earn its cost. Save invention for what the product uniquely does.
- **Aesthetic-usability effect.** Polish buys tolerance for minor friction - it never
  substitutes for the states in `interaction-states.md`.
- **Cognitive load** (Sweller). You cannot reduce a task's inherent difficulty, only the
  noise around it: one accent, three weights, predictable structure, no decorative chrome.

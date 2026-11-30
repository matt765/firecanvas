# Anti-AI-slop

> Adapted from: refero_skill (MIT) `references/anti-ai-slop.md` · Anthropic `frontend-design` (Apache-2.0), Sep 2026 calibration · taste-skill (MIT) v2 AI-tell list · Impeccable (Apache-2.0) `new-work.md` calibration · Impeccable (Apache-2.0) pre-v4 brand register (imagery, single kicker).
> Read on every task.

AI-generated interfaces converge, because averaging is what the training data rewards. The
bar is not "tasteful" - it is "a person made this decision". Everything below is a
default to refuse when the brief leaves the axis open. When the brief pins one of them,
build it properly and ignore the entry.

These lists ban reflexes, not tools. Every entry means: not by default, not on every
section, not instead of a decision. When the chosen direction uses one on purpose and
executes it well, it is allowed. A page stripped of everything below is not the goal -
an empty page is its own kind of slop.

## The clusters

Whole looks that arrive pre-assembled. If you can guess the aesthetic from the category
alone, you landed in one.

1. **Warm cream + high-contrast serif + terracotta.** Ground near `#F4F1EA`, one italic
   serif word, olive/clay/rust accents, very airy spacing, "calm editorial" positioning
   regardless of the product. Excellent for an editorial or hospitality brand; slop when
   applied to a dev tool, a dashboard or a fintech page.
2. **Near-black + one acid accent + glow.** Tinted near-black (`#0B0B0B`, `#111`),
   neon green or vermilion, coloured halos under everything.
3. **Broadsheet editorial.** Hairline rules, zero radius, dense newspaper columns, italic
   display serif, small tracked mono labels, on a product that is not a magazine.
4. **The SaaS card kit.** Content chopped into identical rounded cards, one radius on
   everything regardless of hierarchy, the same soft grey shadow `rgba(0,0,0,.1)` under
   each, gradient washes as decoration.
5. **Indigo/violet.** `#6366f1`, `#8b5cf6`, `#7c3aed` - the single most reliable
   fingerprint, straight from the default framework palette.
6. **Dark mode by default.** Dark is a brand decision; `color.md` says when light is the
   baseline and how to build dark when the brief asks for it.

## Template chrome

Ornaments are not the problem; ornaments repeated as grammar are. Each item below is a
signal when it arrives on autopilot, on every section, whatever the subject. Used once,
on purpose, as the page's own voice - one strong kicker, spec-style section numbers on a
technical page, a strip of slogans in a loud lane, a badge that says something true - it
is a decision, not a tell.

- A tracked-out ALL-CAPS eyebrow above every heading. One kicker can be voice; a kicker
  over every section is scaffolding, and the heading should carry its own weight.
- Numbered section markers (`01 / 02 / 03`, `001 · Capabilities`) stamped on every section
  of content that is not a sequence and has no spec-sheet voice.
- Meta strings joined with middle dots (`Design · Motion · Spatial`) as filler under
  every title.
- Labels built as `WORD - fragment` with a spaced em dash. Zero em dashes is the safe rule
  in UI copy; a hyphen or a rewritten sentence always works.
- A `→` appended to every link and button by reflex.
- One word of a headline swapped into another face, italicised or colour-shifted purely to
  create "taste".
- Pills above the H1 ("Now in beta", "v0.6", "INVITE-ONLY") as a default opener, unless
  the brief is a launch.
- Scroll cues ("Scroll", "↓ scroll to explore").
- Decorative status dots, and strips of words or badges added because the hero felt empty.
- Locale/time/weather strips ("Lisbon, 14:02, working with founders") with nothing to say.
- Version footers (`v1.4.2`, `Build 0048`) on a marketing page.
- Emoji as feature icons (✨🚀🎯⚡🔥💡), emoji or Unicode glyphs standing in for an icon
  system, and the sparkle icon as shorthand for "AI".
- Avatars drawn as initials on a gradient, in testimonials.
- Rows of round numbers: "10k+ users", "99.9% uptime", "4.9 rating", "10× faster". They
  read as generated even when invented with care; write the specific number or cut the
  line.
- Aurora blobs: blurred radial or conic gradients floating behind centred hero text **as
  filler**. A deliberate colour field is a different thing - `color.md` has the five
  conditions that separate one from the other.
- Colored glows: `box-shadow` with a 24px+ blur in a non-grey colour, under every card
  and button by default.

## Structural tells

- **Cards everywhere.** Default to no cards; `layout.md`, "Grouping", has the test.
- **The same section shape eight times.** Across eight sections use at least four
  different layout families.
- **Hero with text left, image right**, then three feature cards, then testimonials, then
  pricing, then FAQ, then CTA - the skeleton every generated landing page shares.
- **Perfect symmetry with no tension**, everything centred.
- **`border-t` + `border-b` on every row** of a long list.
- **Progress bars with filled tracks** used as comparison visuals.
- **Two or more competing accents**, or an accent used on six things per screen on a
  Restrained palette.

## Two failure modes worth naming

**Reference averaging.** Real research, then destroyed by averaging strong references into
their safest midpoint: dark canvases become cream, acid accents become clay, geometric sans
becomes polite serif, zero-radius becomes soft cards. Synthesis means choosing one primary
direction and keeping its signature traits, letting secondary references contribute one or
two details.

**Token role drift.** Using real tokens but changing what they mean: an accent reserved for
the primary action becomes a section background; code-syntax colours become UI accents;
decorative pastels become core surfaces. A token's role is part of the token.

## Where the soul goes

Roughly 80% proven patterns, 20% decision. Spend the 20% on:

- one bold visual move - a type choice, one colour decision, an unexpected proportion;
- voice in the microcopy: "Start tracking" beats "Get started";
- one detail only someone who used the product would add - a keyboard hint, a status
  phrased in the product's own vocabulary;
- one visual that stops the eye where the composition needs media: the product itself,
  built in HTML/CSS/SVG with concrete content (an app view, a terminal session, a
  diagram, a chart), a crafted SVG illustration with a clear character (a sticker, an
  emblem, a map, contour lines, a simple scene), or a real photograph. A grey box where
  the product should be is a failure, not restraint. Off limits: styleless clip-art, CSS
  imitating photography, random blobs.

If someone outside the project could screenshot the result and name the product, it has
soul. If not, it is a template.

On Persuade and Experience surfaces the decision share is larger than 20%: refusing the
defaults above is the floor, and `expressive.md` is what to build instead.

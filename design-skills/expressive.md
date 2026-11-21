# Expressive - permission to go big

> Adapted from: Impeccable (Apache-2.0) brand register, pre-v4 `reference/brand.md`, including its font selection procedure and brand permissions · Open Design (Apache-2.0) `OFFICIAL_DESIGNER_PROMPT` multi-variant guidance and vocalize-first spread lines · taste-skill (MIT) `redesign-skill` upgrade techniques, static ones only.
> Read on every Persuade and Experience task, next to `persuade.md`. The other files say what to refuse; this one says what to take.

AI-generated landing pages have flooded the web, and average is no longer findable.
Restraint without intent reads as mediocre, not refined. A Persuade or Experience surface
needs a point of view, a specific audience and a willingness to risk strangeness. Safe is
invisible. Go big or go home.

Everything below has to be visible at rest. Variants are static: no entrance motion, no
scroll effects, no script-driven reveals. Ambition lives in type, colour, space,
composition, imagery and finished detail.

**How to read the refuse lists.** The bans elsewhere in this folder target default
reflexes, not tools. Each item means: not on autopilot, not in every section, not instead
of a decision. When the chosen lane uses it on purpose and it is well made, it is allowed.

## Name the lane, with a real reference

Before the first line of CSS, name the aesthetic lane and one concrete reference for it:
a type-foundry specimen page, Swiss poster minimalism, acid maximalism, a 1970s field
manual, a risograph zine, a terminal-native dev tool, a luxury hotel brochure, a
museum wayfinding system. "Modern and clean" is not a lane. Unnamed ambition becomes
beige.

Then commit to that lane's signature traits instead of averaging them away. If the
reference is loud, the variant is loud.

## A page has layers

A finished landing stacks three layers: enormous typography, one strong visual (the
product, an illustration, or a photograph with character), and a texture of small
finished details. Drop any one and the page looks like a draft. A page of text on a plain
background is a failure, however good the type.

## Choose the face by procedure

Every Persuade and Experience project, never skipped:

1. Write three physical-object voice words for the brief (`typography.md`).
2. Name the three faces you would reach for by reflex. Any on the reflex-reject list is
   out; if all three survive, distrust them anyway.
3. Look through real catalogues with the three words in mind - Klim, ABC Dinamo,
   Velvetyne, Pangram Pangram, Future Fonts, then Google Fonts. Find the face the brand
   would be printed in as an object: a museum caption, a terminal manual, a fabric label,
   a concert poster, a diner receipt. Reject the first thing that merely looks designy.
4. Cross-check: elegant is not automatically serif, technical is not automatically sans.
   If the pick matches the original reflex, start again.

A mockup loads faces from Google Fonts or `@font-face`. When the face that fits lives in a
commercial catalogue, use it as the brief and load the closest freely licensed face.

## Typography is the first lever

- Display type is allowed to be enormous: a hero headline at 120-240px on a 1440px page,
  a single oversize word as the whole hero, numerals as image.
- Use weight contrast that jumps: 800-900 against 300-400, or a hairline display against
  a sturdy body. A page where every heading is 600 has no voice.
- Unexpected cuts are welcome: a condensed display, a mono used as voice in a technical
  lane, a mixed-case headline, an italic set large.
- Scale ratio 1.333-1.5 on these surfaces, per `typography.md`. Fluid `clamp()` on
  display, with the maximum no more than about 2.5× the minimum.

## Colour commits at page scale

Persuade and Experience surfaces have permission for Committed, Full palette and Drenched
strategies (`color.md`). Use them. A single saturated colour spread across a hero is
voice, not excess. When colour carries the brand, do not hedge with neutrals around the
edges. A calm brand and a restless brand never share palette mechanics.

## Space is the luxury

Marketing pages breathe. At 1440px, sections sit 128-200px apart, the hero gets the most
air on the page, and one element per fold is allowed to own the space around it.
Dense is a choice for dashboards and catalogues, not the default for a landing page. When
in doubt, double the spacing between sections and keep groups tight inside them.

## Composition

- Either asymmetric or rigorously gridded. Both read as designed; the failure is the
  generic centred stack in between.
- Break the grid on purpose: an element that overlaps the next section, an image that
  bleeds off the edge, a column that runs wider than its neighbours.
- Art direction per section. Sections may live in different visual worlds when the
  narrative wants it: a full-bleed colour field, then a quiet reading column, then a
  dense specimen grid. Consistency of voice beats consistency of treatment.
- Single-purpose viewports: one dominant idea per fold, deliberate pacing down the page.

## Show the product

A product landing shows the product. Build it in HTML, CSS and inline SVG with concrete
content: an app view, a terminal, a flow diagram, a chart. A grey placeholder where the
product belongs is a failure.

- Frame it: a window chrome with title bar, a browser bar with a believable path, or a
  drawn device. The frame says "this is the real thing".
- Fill it with data that looks lived in: real-sounding file names, timestamps, unround
  numbers, a half-finished row, one item in an error state.
- Direct the eye: a highlighter mark, a circled value, a hand-set annotation with a thin
  leader line pointing at the feature the headline promises.
- Let it be big and let it overlap the next section or bleed off the edge.

Shapes that work: a call transcript with highlighted phrases and a margin note; a terminal
running one command with its real-looking output; a flow diagram of nodes and labelled
arrows; a chart with one annotated turning point; an inbox or table view with a selected
row and its detail panel open.

## Imagery and illustration

When the brief implies imagery - food, travel, places, people, products, hobbies -
ship it; zero images on such a brief is a bug (`imagery-and-icons.md`). One decisive
photograph beats five mediocre ones.

Crafted SVG illustration is welcome when it fits the lane: stickers and stamps, emblems
and seals, maps and contour lines, diagrams, simple scenes with a clear character (a moon
over a ridge, a parcel on a doorstep). Keep one drawing style, one stroke weight and the
page palette. What stays refused is clip-art with no style, CSS faking photography and
random blobs.

## Details that finish a page

Small devices are what make a mockup look shipped rather than generated. Used as the
page's voice, not as grammar repeated on every section: one strong kicker above the hero
headline; a small metadata line (version, date, place, edition); a band of short phrases
across the page; stamps, badges, a sticker overlapping a corner; captions under
photographs and figures; spec-style section numbers (01 / 04, §2.1) when the content is a
sequence; a callout annotation, a footnote, a signature. Two or three, chosen for the
lane, beat none and beat all of them.

## Depth that holds still

Flat sections with text on a plain background read as unfinished. Static depth that fits
the lane:

- layering: negative margins or `transform` so a product view, a photo or a card overlaps
  the section boundary;
- full-bleed fields: a section that is entirely one colour or one image;
- shadows tinted with the surrounding hue instead of black at low opacity, all from one
  light direction;
- texture when the lane is physical - print grain, paper, halftone, a fine grid or dot
  pattern drawn with CSS gradients or a small inline SVG;
- glass, glow and hard offset shadows when the lane is built on them, not as decoration
  on a lane that is not.

## Brand permissions, held still

Persuade surfaces can afford what Operate surfaces cannot. Take them: single-purpose
viewports; typographic risk (enormous display, an unexpected italic, mixed case, one word
as the hero); an unexpected colour strategy; art direction per section. Motion is not on
this list - variants are static.

**Vary across projects.** If the last brief became a serif-display landing on cream, this
one does not. Rotate lanes, palettes and page concepts so the output never converges on
one house look.

## Spread across a run of variants

Plan one line per variant, naming the page concept and the style, before building any of
them. Same brief, fundamentally different concepts. Concepts to draw from for a landing:

- manifesto hero, one long argument, single action;
- comparison-first: the page opens on the table against the status quo;
- product reveal: a large built product view carries the first two screens;
- testimonial wall as the main body, problem statement above it;
- specimen grid: the product's output shown as a catalogue;
- field guide: numbered chapters because the content really is a sequence;
- integrations or ecosystem map as the hero;
- story scroll: one narrative told across full-bleed sections.

Example spread lines:

> 1 - Swiss poster: comparison-first, white canvas, one red field, grotesk at 200px, strict 12-column grid
> 2 - Acid maximalism: manifesto hero, drenched lime, black condensed display, stickers of real UI overlapping sections
> 3 - Terminal-native: product reveal, near-black with one amber accent, mono as voice, dense spec tables
> 4 - Luxury brochure: story scroll, deep green drench, large photography, hairline serif at 160px
> 5 - Risograph zine: manifesto hero, pink and blue two-colour print on off-white, halftone grain, a round SVG sticker stamped over the headline corner
> 6 - Dev-tool spec: product reveal, terminal window running one command beside a node diagram of the pipeline, §-numbered sections, one green accent
> 7 - Editorial review: story scroll, large serif headline over a built app view with highlighter marks and margin notes, captions under every figure

## Check

- A designer could name the lane and the reference after one look.
- The page has all three layers: big type, one strong visual, finished details.
- On a product landing, the product is shown, built in HTML, with concrete content.
- Something on the page is bigger, bolder or emptier than a cautious designer would dare.
- The type scale has at least one jump of 3× or more between display and body.
- At least one section is a full colour field or a full-bleed image.
- The page would still be recognisable with the logo removed.

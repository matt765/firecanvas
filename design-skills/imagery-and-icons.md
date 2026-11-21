# Imagery and icons

> Adapted from: refero_skill (MIT) `references/icons.md` and `references/anti-ai-slop.md` (media role) · Impeccable (Apache-2.0) imagery discipline, v4.3.1, and pre-v4 brand register (product views and SVG count as imagery) · Unsplash hotlinking guidance.

## Imagery is not optional on briefs that imply it

Restaurants, hotels, travel, fashion, food, photography, hobbies, physical products: a page
about a place or a thing, with no picture of it, reads as unfinished, not as restrained.
Zero images on an image-led brief is a bug.

- Search for the physical object, not the category: "hand-cut pasta on a scratched wooden
  table" beats "Italian food"; "cypress above a limestone façade at dusk" beats "hotel".
- One decisive photograph beats five adequate ones. Padding with more stock does not rescue
  an indecisive hero.
- Give every image an aspect ratio and dimensions so nothing jumps while it loads, and
  `loading="lazy"` below the fold.
- Alt text carries the information, in the page's own voice: "Coastal fettuccine, hand-cut,
  served on the terrace" - not "pasta dish". Decorative images get `alt=""`.

**Unsplash and placeholders.** In a mockup, themed Unsplash URLs are the default for
photography; verify each URL resolves before shipping it rather than guessing a photo ID
that 404s. `https://placehold.co/{W}x{H}` is a last resort, for when no verified photo,
built product view or illustration can stand in - and never in the hero. What is never
acceptable: faking photography with CSS blobs or gradient rectangles, or collapsing an
image-led composition into text because the picture was inconvenient. When a placeholder
is truly unavoidable, give it the right proportions and an honest label.

Never scrape real brand assets - logos, product shots, press photos - into a mockup.

## The product view is an image

On a SaaS or tool landing, the strongest picture is the product itself, built in HTML,
CSS and inline SVG: an app view in a window frame, a terminal with output, a flow
diagram, an annotated chart. It beats stock photography of people at laptops, and a grey
rectangle where the product belongs is a failure. `expressive.md` covers how to make it
look real. Give it a text alternative like any other image: a short `aria-label` or
caption that says what the view shows, with the inner chrome `aria-hidden`.

## Icons

Treat icons as typography: functional, consistent, sized to the text they sit beside.

| Where                               | Size    |
| ----------------------------------- | ------- |
| Inline with body text, dense tables | 16px    |
| Buttons, nav, form controls         | 20-24px |
| Feature blocks, empty states        | 28-32px |

- A mockup is one self-contained file, so icons are inline SVG drawn into the page. That is
  an advantage: an own set, on one grid with one stroke weight, is among the few details
  that read as made rather than assembled. The default library set everyone ships is itself
  a tell.
- One set for the whole page, drawn or borrowed. Mixing two libraries reads as a collage.
  Match stroke weight to the text weight around it.
- Stroke 1.5px reads lighter and scales better; 2px is the common default; 2.5px holds up
  at small sizes. Keep it constant across the set.
- `currentColor` by default, so icons follow text and themes. Semantic colour only for
  status.
- Optical centring beats geometric: a play triangle moves right 0.5-1px, a chevron toward
  its point. Circles read lighter than squares at the same stroke - aim for equal visual
  mass, not equal measurements.
- Meaningful icons need 3:1 contrast; icon-only buttons need an `aria-label` and a 44px hit
  area even when the glyph is 20px. Decorative icons get `aria-hidden="true"`.
- No emoji as icons. No sparkles as shorthand for AI. No cliché metaphors - rocket for
  launch, lightbulb for idea, shield for security - where a specific object exists.

## Illustration and generated graphics

Crafted SVG illustration is welcome: stickers and stamps, emblems and seals, maps and
contour lines, diagrams, charts, patterns, simple scenes with a clear character (a moon
over a ridge, a parcel on a doorstep). Hold it to one drawing style, one stroke weight and
the page palette, and make it look intended at full size.

Still refused: clip-art with no style, CSS gradients and shading pretending to be a
photograph, and random blobs filling space. Grain as the surface texture of a physical
lane is a different thing (`expressive.md`). If the design wants a photograph and none can
be verified, draw something with character or change the composition - do not fake one.

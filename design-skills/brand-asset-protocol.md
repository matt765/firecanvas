# Brand asset protocol

> Source: Open Design (Apache-2.0) `discovery.ts` brand-asset branch, trimmed.
> Optional. Skip it unless the trigger below is met.

## When this applies

Run it only when the user points at an existing brand to match: a URL, a screenshot, a CSS
file, an attached brand guide, or "make it look like _our_ site". Then the job is fidelity,
not invention.

**Skip it** when the user is exploring from scratch, asking for several styles, naming an
aesthetic rather than a company, or when a `DESIGN.md` is already in play - that file is
the brand contract and it wins.

## Five steps, before any HTML

1. **Locate.** List what you were given. If it is a URL, look for `/brand`, `/press` or
   `/about`. If it is a screenshot, note what is actually visible in it.
2. **Collect.** Pull the CSS, the brand PDF, the screenshots - whatever exists.
3. **Extract real values, never remembered ones.** Read hex and `oklch()` values and
   `font-family` stacks straight out of the stylesheet. From a screenshot alone, say which
   colours you are picking by eye and that they are approximate.
4. **Codify.** Write down six colour roles - background, surface, foreground, muted,
   border, accent - three font stacks (display, body, mono, with real fallbacks), and three
   to five posture rules you can see: radii, border weight, accent budget per screen,
   spacing rhythm, density.
5. **State the system in one sentence**, then build.

## While building

- The brand's values override every default in this folder, including the reflex-reject
  font list: a brand that already ships one of those faces keeps it.
- What the brand does _not_ specify still follows the rest of these files - contrast,
  states, spacing rhythm, accessibility.
- Never copy real logos, product photography or press assets into a mockup; use a neutral
  wordmark or a labelled placeholder in their place.
- If the extracted palette fails contrast, say so and show the corrected value rather than
  shipping unreadable text.

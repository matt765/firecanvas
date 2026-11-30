# Typography

> Adapted from: Open Design (Apache-2.0) `craft/typography.md` and `craft/typography-hierarchy.md` · Impeccable (Apache-2.0) `typeset.md` and `new-work.md` reflex list, v4.3.1 · refero_skill (MIT) `references/typography.md`.

## Choose the faces

Write three concrete voice words first - physical-object words, not "modern" or
"elegant": _warm, mechanical, opinionated_; _calm, clinical, careful_. Then find faces that
match those words, as if the brand were an object: a museum caption, a 1970s terminal
manual, a fabric label, a concert poster.

**Reflex-reject list.** These are the training-data defaults; naming one means you stopped
looking, and a subject association ("a bookshop wants a serif") is exactly the reflex the
list exists to break:

Fraunces · Playfair Display · Cormorant · Lora · Crimson · Newsreader · Syne ·
Space Grotesk · Space Mono · IBM Plex · Inter-as-display · DM Sans · DM Serif · Outfit ·
Plus Jakarta Sans · Instrument Sans · Instrument Serif · Geist

Inter, system stacks and workhorse sans faces are still right for **Operate** and **Read**
surfaces, where familiarity is the feature. The list binds **Persuade** and **Experience**.

Two families maximum, and only when the second does a job the first cannot. One family
across several weights often reads cleaner than a timid display/body pair. Never pair two
faces from the same genre - two geometric sans give tension without hierarchy.

When a page is written in a language other than English, check that the chosen face
actually carries its characters; a font served without the extended Latin, Greek or
Cyrillic range falls back mid-sentence and the page shows two typefaces in one word.

## Scale and hierarchy

Multiplicative scale, capped at 6-8 sizes. The ratio depends on the mode:

- **Operate:** 1.125-1.2. Familiar, calm, dense enough to work in.
- **Read:** 1.2 or 1.25.
- **Persuade and Experience:** 1.333 or 1.5. A flat scale on a landing page reads as
  uncommitted; the jump from display to body should be 3× or more.

| Role    | Operate, Read | Persuade, Experience (at 1440px) |
| ------- | ------------- | -------------------------------- |
| Display | 48-72px       | 96-240px, fluid with `clamp()`   |
| H1      | 32-48px       | 56-96px                          |
| H2      | 24-32px       | 36-64px                          |
| H3      | 20-24px       | 22-32px                          |
| Body    | 16-18px       | 17-20px                          |
| Small   | 13-14px       | 14-15px                          |
| Caption | 11-12px       | 12-13px                          |

On Operate and Read, display tops out at 6rem (96px). 48-72px is the default; an
editorial display headline on a Read surface - an article, a long-form guide - runs
56-96px (`read.md`).

On fluid display sizes keep the maximum no more than about 2.5× the minimum, so the
headline still fits at 360px.

Hierarchy is contrast, not a list of sizes. Use at least two vectors on the element that
leads - scale, weight, spacing, tracking, or a break in alignment - and let everything else
step back. Three visible levels above the fold is usually the limit; a fourth means the
composition, not the type, needs fixing.

Avoid the graduated weight ladder (regular → medium → semibold → bold, one step each).
Weight should jump. Three weights carry most interfaces: read (400/450), emphasise
(500/550), announce (600). Persuade and Experience display type may go to the extremes -
800-900, or a 200-300 hairline at large size - when the face is drawn for it.

## Line height, measure, tracking

- Display and H1 (32px+): 1.0-1.2. Body: 1.5-1.6. Small text: 1.5.
- Prose measure 45-75 characters; `max-width: 65ch` is a safe default.
- Light text on a dark ground needs compensation on three axes at once: +0.05 line height,
  a touch of tracking, one step more weight.

Tracking is the most-skipped rule in generated design:

| Context              | Letter-spacing                  |
| -------------------- | ------------------------------- |
| Body (14-18px)       | 0                               |
| Small text (11-13px) | +0.01 to +0.02em                |
| UI labels, buttons   | +0.02em                         |
| ALL CAPS             | **+0.06 to +0.1em, always**     |
| Headings 32px+       | −0.01 to −0.02em                |
| Display 48px+        | −0.02 to −0.03em, floor −0.04em |

## Details that read as craft

- `text-wrap: balance` on headings, `text-wrap: pretty` on paragraphs.
- `font-variant-numeric: tabular-nums` in tables, counters, prices and anything that
  changes in place or stacks in a column.
- Real quotation marks and apostrophes, not the typewriter ones.
- Paragraph rhythm: space between paragraphs **or** first-line indent, never both.
- Never `text-align: justify` on the web - it opens rivers with no hyphenation to fix them.
- Never `font-family: system-ui` alone on a display heading. Pair it with a real choice.

## Check

- Heading, body, label and metadata roles are recognisable without reading the words.
- Long headings and long words survive every width.
- Nothing above the fold competes with the entry point.

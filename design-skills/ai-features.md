# AI features in an interface

> Sources: patterns restated from Nielsen Norman Group's AI chatbot guidelines (Apr 2026), IBM Carbon for AI, Google PAIR People + AI Guidebook, Apple HIG generative-AI guidance, and the Shape of AI pattern catalogue · EU AI Act Article 50 for the disclosure duty.

Designing a product with an AI feature is mostly ordinary interface design plus three
obligations: say it is AI, show what it used, and make it easy to correct.

## Disclosure

- A person interacting with an AI system has to be able to tell - EU AI Act Article 50
  makes that explicit from August 2026 for systems in scope, and it is basic honesty
  everywhere else. A small persistent label beats a one-off disclaimer.
- Mark generated or AI-assisted content where it appears, not only in a footer.
- The AI styling - whatever visual mark you use for "this came from the model" - is a
  signal, never decoration. If it appears on things the model did not produce, it means
  nothing.
- Say what the feature can and cannot do, in the entry point, before the first prompt.

## Entry and input

- Suggested prompts as tappable chips or buttons, not as a paragraph of italic examples.
  Three to five, specific to the surface.
- The input says what it accepts ("Ask about your invoices"), and the affordances around it
  say what else is possible: attachments, modes, tone.
- Never autofocus a chat input on mobile - it opens the keyboard over the content.

## The answer

- Stream it, but never auto-scroll the reader to the end - let people read while it writes.
- Progressive disclosure: the answer first, the reasoning, sources and details behind a
  control.
- Citations next to the claim they support, linked, with the source name visible.
- Show images, tables and files inline rather than as a list of links.
- Give a stopping control while it is generating, and a regenerate afterwards.

## Correction and control

- Every generated artifact has Edit, Regenerate and Undo within reach, and an obvious way
  back to the version before the AI touched it.
- Feedback in one click (useful / not useful), with an optional reason - and do not make it
  the only way to fix a wrong answer.
- When the automation fails, hand control back with the manual path intact, not a dead end.
- Destructive or costly AI actions confirm like any other destructive action, and say what
  will be sent where.

## States

- Thinking states say what is happening ("Searching your files…"), not just spin.
- Empty state teaches the feature with two or three concrete examples.
- Error states distinguish "the model could not answer" from "the request failed", and
  both offer a retry.
- Long or expensive operations show progress and a cost or limit when one exists.

## Tone

Calm, specific, no hype. The feature is a tool, not a personality: "Draft written from
your last three notes" beats "✨ Magic in progress ✨". Never claim certainty the system
does not have - "Check this before sending" is a feature, not an apology.

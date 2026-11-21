# Forms

> Sources: Open Design (Apache-2.0) `craft/form-validation.md`, web parts only · refero_skill (MIT) `references/craft-details.md` · GOV.UK Design System question-page pattern · Baymard Institute checkout research (2023-2025) for the failure rates.

## Structure

- One visible `<label>` per field. A placeholder is not a label: it disappears exactly when
  the user needs it. Placeholders show _format_ - `name@company.com`, `MM/YY`.
- Mark the optional fields, not the required ones, when most are required. "(optional)"
  beats an asterisk nobody decodes.
- One question, or one tight group of questions, per step in a long flow. A short form on
  one page beats a wizard; a long or branching form is the opposite.
- Ask for as little as possible. Baymard's benchmark puts an ideal checkout at 7-8 fields;
  the average site ships nearly twice that.
- Never ask twice for something the user already gave you in the same process
  (WCAG 2.2 SC 3.3.7, Level A). That includes "confirm your email".

## Input attributes carry half the usability

```html
<input type="email" inputmode="email" autocomplete="email" spellcheck="false" />
<input type="tel" inputmode="tel" autocomplete="tel" />
<input
  type="text"
  inputmode="numeric"
  pattern="[0-9]*"
  autocomplete="postal-code"
/>
```

`type` picks the mobile keyboard, `autocomplete` lets password managers and browser autofill
work, `inputmode="numeric"` beats `type="number"` for codes and postcodes (no spinners, no
stripped leading zeros). Font size on inputs at least 16px, or iOS zooms on focus. Never
block paste - on password and verification-code fields it is hostile and an accessibility
failure.

## Validation timing

1. Nothing while the field is untouched. Style with `:user-invalid`, not `:invalid`, or the
   page loads covered in red.
2. Validate on blur, after the user has had a chance to finish.
3. Once a field is invalid, re-validate as they type so the error clears the moment it is
   fixed.
4. On submit, validate everything, move focus to the first error (or to an error summary at
   the top of a long form), and never clear what they typed. Wiping a card number after an
   unrelated error is a documented abandonment cause.
5. Background checks - is this username free - are debounced and never block typing.

## Error messages

What happened, why if it helps, what to do now. Four to seven specific messages per complex
field beats one generic catch-all: "Phone number is too short" tells the user something,
"Invalid input" does not.

```html
<label for="email">Email</label>
<input
  id="email"
  type="email"
  aria-describedby="email-error"
  aria-invalid="true"
/>
<span id="email-error" role="alert"
  >Email needs an @ and a domain. Example: name@company.com</span
>
```

`role="alert"` belongs on the inline message that appears without focus moving. Do not put
it on an error summary you also move focus to - it gets announced twice.

## Submit and after

- The submit button stays enabled until it is pressed, then shows a loading state and locks
  against double submission. Never grey out a submit button to indicate "you have not
  finished" - show the errors instead.
- Say what the button does: "Create account", "Pay £24", not "Submit".
- On success, confirm in place and say what happens next.
- Warn before discarding unsaved changes.

## Check

- Keyboard only, top to bottom, with a visible focus ring at every stop.
- Every error is reachable and readable by a screen reader.
- The form still communicates with CSS only - no state hidden behind script.

# Full output

> Source: taste-skill (MIT) `skills/output-skill/SKILL.md`, adapted.
> Read on every task. It costs twenty lines and saves the most common failure of a multi-variant run.

Ask for eight variants, get eight finished variants. A partial output is a broken output.

## Banned in code

`// ...`, `// rest of the code`, `// implement here`, `// TODO`, `/* ... */`,
`// same as above`, `// continue the pattern`, a bare `...` standing in for markup you did
not write.

## Banned in prose

"Let me know if you want me to continue", "for brevity", "the rest follows the same
pattern", "similarly for the remaining variants", "I'll leave that as an exercise".

## Banned structurally

- Shipping a skeleton when the request was a finished page.
- Writing the first and last sections and skipping the middle.
- Describing what a section would contain instead of building it.
- Building variant 1 fully and compressing variants 6, 7, 8 into thinner pages.

## How to run it

1. **Count.** Read the request, count the deliverables, lock the number.
2. **Build.** Every deliverable complete, at the same quality bar. Later variants get the
   same nav, hero, section depth and finish as the first one.
3. **Check.** Before answering, compare what exists on disk against the number you locked.

Differentiation between variants lives in structure, palette, type and composition - never
in how finished they are.

## When the output will not fit

Do not compress, do not skip ahead, do not let quality decay to fit. Write at full quality
to a clean breakpoint - the end of a file - and stop with:

```
[PAUSED - 5 of 8 complete. Say "continue" to resume from: variant 6]
```

On "continue", pick up exactly where you stopped. No recap, no repetition.

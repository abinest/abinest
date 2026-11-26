# Code comments

The default is no comment. This applies to every file type, including tests, config, YAML, Prisma and shell.

Write one only when the code cannot show something a reader needs to change it safely:
- a constraint imposed from outside (library quirk, protocol, platform behaviour)
- a trade-off or a rejected alternative that looks like the obvious choice
- an invariant that breaks something elsewhere if violated

## Do not write
- Narration of what the next line, block, function or test does.
- Doc comments that restate a class, method, field or type name.
- Section headers or labels above a group of lines.
- Descriptions of behaviour that the types, names, error messages or tests already state.
- References to the change itself: what was added, removed or previously there.
- References to planning artifacts (`design D3`, task numbers, spec names).

## When a comment is justified
- Keep it to one line, two at most. Explain why, not what.
- Write it in English.
- If a better name or a small extraction would make it unnecessary, do that instead.

## Existing comments
- Update or delete a comment that your edit makes wrong. Do not make it longer.
- Do not add comments to code you did not otherwise change.
- Do not remove unrelated comments unless asked.

Before finishing a task, reread the diff and delete every added comment that fails these rules.

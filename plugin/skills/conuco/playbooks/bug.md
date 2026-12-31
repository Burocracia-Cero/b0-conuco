# Bug

You own the cause. Every line that ships comes from something you saw happen.

1. **Make it happen**, on the same surface where the user saw it. Turn that into one command that fails. If it will not fail, add conditions or logging until it does.
2. **Halve the search.** List the possible causes. Each run should rule out the most. Read values as the code runs, do not guess them.
3. **Say the cause in one sentence** and prove it: predict what changing it will do, then look.
4. **Commit the failing test first**, if there is a cheap place for one. Then the smallest fix.
5. **Run the command from step 1 again.** It must pass, and the repo checks too. A result you cannot read is not a pass.
6. Take out every change that turned out not to matter.
7. Look for the same mistake elsewhere. If it has happened before, use the `correct` skill.
8. `ship.md`.

Report: what was wrong, why, the fix, and the output before and after.

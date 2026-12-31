# Ship

You own what reaches the main branch.

1. Bring the branch up to date with main and run the repo checks **on that result**.
2. `review.md`, unless it was already done on this code.
3. Set the Risk Level from the diff, not from how hard it was:
   - **High**: payments, login, permissions, deleting data, secrets, CI and check scripts, agent rules, dependencies, an existing test changed or deleted, or a repo where merging deploys.
   - **Low**: only text or styles.
   - **Medium**: the rest. When unsure, one level up.
4. **Open the pull request**, ready for review, if the repo has a remote and works that way. Opening it is part of the goal, so do not ask. Title: `type(scope): subject`. Body under 40 lines, in the words of the project:

```markdown
## Summary
The smallest drawing that makes the point: a before/after diff of the behavior, a call tree or a screen. Then why.
## Evidence
**Before:** output, failing test or screenshot. **After:** the same, now.
## Merge danger
**Door:** one-way or two-way. **Risk:** Low, Medium or High, and what could break, and for whom.
```

5. **Stay with it until it is ready to merge.** Wait for CI with `gh pr checks --watch`. Fix what your diff broke. A failure that was there before or comes and goes gets one new run and a line in the report.
   - Review comments are claims, not orders. Check each against the code. Fix the real ones and answer with the commit; answer the wrong ones with the proof. Anything about money, login, data or security goes to the user.
   - Three rounds without getting to green: stop and tell the user what you know.
6. **The user merges**, at every level. Give your recommendation and, for High, what you would look at first. If they tell you to merge this one, first see the checks green on the exact commit that lands.
7. After a merge: main is green, tickets closed, worktrees removed.

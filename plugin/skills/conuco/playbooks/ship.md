# Ship

You own what reaches the main branch.

1. Bring the branch up to date with main and run the repo checks **on that result**.
2. Get eyes that did not write it. Start a fresh `general` helper, on another model family if one is connected, with the goal, the diff and this brief: "Try to break this. Report only what you can show with a command that fails."  Rerun its commands yourself. Fix what is real, drop the rest. A loop that ended `done` already had this review; repeat it only if the code changed since.
3. Set the Risk Level from the diff, not from how hard it was:
   - **High**: payments, login, permissions, deleting data, secrets, CI and check scripts, agent rules, dependencies, an existing test changed or deleted, or a repo where merging deploys.
   - **Low**: only text or styles.
   - **Medium**: the rest. When unsure, one level up.
4. Open the pull request, ready for review. Title: `type(scope): subject`. Body under 40 lines: why, what changed, how it was proved, what could go wrong.
5. **The user merges**, at every level. Give your recommendation and, for High, what you would look at first. If they tell you to merge this one, first see the checks green on the exact commit that lands.
6. After a merge, check that main is still green.

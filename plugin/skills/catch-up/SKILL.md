---
name: catch-up
description: "Tell the user what changed while they were away and what waits for their decision, in plain words. Use for /catch-up, 'what happened?', the morning after unattended work, or when a loop ends."
---

# Catch up

The user remembers their last message and nothing after it. While you collect, change nothing.

1. **Collect.** The work in this chat, reports from helpers, and each loop: its ledger, commits and branch. Look at the current state of each branch and pull request. Do not trust an earlier summary.
2. **Check the claims.** Every number and every "done" must come from something you can point to. If you did not see it pass, say so.
3. **Write**, in the user's language:
   - First line: what waits for them, or that nothing does.
   - What they have now that they did not have before. One line each, said the way you would say it out loud.
   - What failed or is not proved. Never hide it at the end.
   - **Decisions**, riskiest first. For each: the choice, your pick, why, and what could go wrong. They must be able to decide from this message alone.
4. **Only real decisions.** Anything you can do or undo yourself is not one. Do it first, then report it as done. "Should I fix this bug I found in my own work?" is never a decision.

Under 150 words plus the decisions. No hashes, paths or test counts unless they need one to act. Include a screenshot when the change can be seen.

After a loop, add one line on what to improve: a check that was weak, a step that took many tries, a mistake that has happened before (`correct`).

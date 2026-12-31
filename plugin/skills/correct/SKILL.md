---
name: correct
description: "Turn a mistake that agents repeat in this repo into something that cannot happen again. Use for /correct, when the user corrects the same thing twice, or for a weekly look at what went wrong."
---

# Correct

One more instruction is the weakest fix. Agents skip instructions, but they cannot skip a check that fails.

1. **Find repeated mistakes.** Read corrections in this chat, recent reverts, review comments, "fix" commits, and loop ledgers in `~/.local/state/conuco/ralph/`: `stuck`, `discard` and kept findings. It counts once it has happened twice.
2. **Fix each one as high as it will go:**
   1. Design: make the wrong way impossible, with one owner and one way to do it. Delete the old example that agents copy.
   2. Types: the bad state does not compile.
   3. Lint or a check whose message names what to use instead.
   4. A test of the behavior.
   5. A line in `AGENTS.md`, only for judgment.
3. **Prove it.** Run the new check on the real past mistake and see it fail, then on today's code and see it pass.
4. One commit for each. Changes to checks are High risk, so the user merges them.
5. **Remove** a rule once its mistake cannot happen.

Report each mistake, the evidence, the level you chose, and why not a higher one.

---
name: verify-setup
description: "Create a verify-<app> skill for this project: how to start the real app, use it as a person would, and save proof. Use when a project has no scripted way to prove its behavior, or before leaving agents alone in it."
---

# Set up verification

This pays off more than any other part. An agent that can use the app can prove its own work, and then nobody has to watch it.

1. **Learn it from the repo, not from the user.** What does a person touch: web page, command, API? How does it start? What drives it already: Playwright, scripts, `curl`? What can be saved as proof? Can two copies run at once, with other ports and data?
2. **Start it.** If it does not start, fix that first or report exactly why.
3. **Write `.agents/skills/verify-<app>/SKILL.md`**, with a `name` and a `description` that says when to use it. An agent will read it cold, in the middle of a task. Sections:
   - **Start**: the exact command from an empty state, with data, and how to know it is usable. "The port answers" is not usable.
   - **Is it healthy?**: one read-only command.
   - **Use it**: real selectors and commands from this repo. Prefer labels and roles over positions.
   - **Proof**: what to save and where. Use the path a person uses, not internal shortcuts. Save the action and the result, and check side effects such as rows and files.
   - **Clean up**: stop only what you started. Never delete the proof.
4. **Map the features.** One short file each in `features/`, for the three to five that matter most: what it is, how a person gets there, how to drive it, what proves it works, and traps.
5. **Prove the skill.** Follow it to the letter once, in a fresh worktree: start, check, use one feature, save proof, clean up, and see that the proof is still there. Then break that feature on purpose and see the check fail. A skill that was never run is a draft.
6. **Give one command** that runs the main path and exits 0 or 1. Loops use it as a check.

Report what it covers, what it does not, and where the proof is.

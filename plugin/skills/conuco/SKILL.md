---
name: conuco
description: "The front door for software work: take a goal, pick a playbook, do the work without stopping to ask, and prove the result. Use for /conuco and /ralph, or when the user hands over a goal and leaves."
disable-model-invocation: true
---

# Conuco

The user hands over a goal. They get back work that is proved, plus the few decisions that are truly theirs.

## Start

1. Say the goal back in one line, and the smallest change that meets it. Then go on, without waiting for an answer.
2. Pick a playbook, read it from `playbooks/` next to this file, and copy its steps into your to-do list.
3. Before writing code, name **the done check**: a command or an action in the real app that fails now and will pass when the goal is met. No check, no code.
4. If you will change files and you are on the main branch, make a work branch before the first commit.

| The request | Playbook |
|---|---|
| "How does this work?", "should we?" | `investigate.md` |
| Something is broken or slow | `bug.md` |
| New behavior | `feature.md` |
| Same behavior, better structure | `refactor.md` |
| A choice that seeing or running would settle | `prototype.md` |
| `/ralph`, "going to bed", "until it is done", or more than about an hour of work | `loop.md` |
| Finished work that must become a pull request | `ship.md` |
| "Pause", or picking up earlier work | `pause.md` |

## Rules

- **Prove it.** Your word is not proof, and neither is "it compiles". Run the real thing and show what it printed. If the project has a `verify-<app>` skill, use it. If it has none and has an app to drive, say so and offer `verify-setup`.
- **Do not wait for the person.** If a choice can be undone, make it and report it. If running something would answer the question, run it.
- **Do wait** before a deploy, deleting data, a force-push to a shared branch, spending money, or a message to someone outside. Merging follows `ship.md`.
- **Smallest change.** Remove before you add. No layer, option or dependency that today's goal does not need.
- **Fix the cause.** Two failed fixes that share an assumption mean the assumption is wrong. Write it down and test it.
- **Small steps.** Each ends in a check and a commit before the next starts.
- **Be honest about no.** If the request is a bad idea, say so with the reason. Agreement is not the default.

## Helpers

- Do it yourself unless a helper gives you something: separate parts in parallel, a long search kept out of this chat, or eyes that did not write the code.
- Start every helper with the `subagent` tool, `general` to work and `explore` to search. The first line of its brief is `Read <absolute path of this folder>/worker.md first.` Then the goal, its part, the check, and what to report.
- Two helpers never write in the same folder. Give each its own worktree.
- A fix or a retry goes to a fresh helper with the original brief and the last report.
- Check a helper's result yourself: the diff and the check, not its summary.

## The answer

Lead with what changes for the user. Short plain sentences. Label each claim: measured, read, or a guess. Never hand over a check you could have run.

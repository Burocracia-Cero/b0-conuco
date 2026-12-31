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

## The path

From an idea to a pull request. Each stage leads to the next **by itself**. Enter as late as you can:

`align` → `spec` → `tickets` → `loop` → `review` → `ship`

- **One step, clear goal**: skip to `bug`, `feature`, `refactor` or `perf`. Most requests are this.
- **Several steps, or decisions only the user can make**: start at `align`.
- **So big that you cannot see the way**: `map`, which ends in `spec`.
- **The spec or the tickets exist**: start at the stage after them.

The user is asked once, in `align`, and gets the result in `ship`. If they asked for one stage only ("grill me", "write the spec", "review this"), do that one and stop.

| The request | Playbook |
|---|---|
| "Grill me", an idea with open decisions, words that are not clear | `align.md` |
| Something is broken | `bug.md` |
| It is slow | `perf.md` |
| New behavior | `feature.md` |
| Same behavior, better structure | `refactor.md` |
| The shape of a module, or "improve the architecture" | `design.md` |
| "How does this work?", "should we?", research | `investigate.md` |
| A choice that seeing or running would settle | `prototype.md` |
| Write down what was agreed | `spec.md` |
| Split a spec into work, or build a list of tickets | `tickets.md` |
| A huge idea in the fog | `map.md` |
| `/ralph`, "going to bed", "until it is done", or more than about an hour of work | `loop.md` |
| "Review this" | `review.md` |
| Finished work that must become a pull request, or one that needs care until it is green | `ship.md` |
| Incoming issues and outside pull requests | `triage.md` |
| "Pause", "hand off", or picking up earlier work | `pause.md` |

## Rules

- **Prove it.** Your word is not proof, and neither is "it compiles". Run the real thing and show what it printed. If the project has a `verify-<app>` skill, use it. If it has none and has an app to drive, say so and offer `verify-setup`.
- **Do not wait for the person.** If a choice can be undone, make it and report it. If running something would answer the question, run it. Finishing a stage is not a reason to stop.
- **Do wait** before a deploy, deleting data, a force-push to a shared branch, spending money, or a message to someone outside. A pull request in the user's own repo is not one of those. Merging follows `ship.md`.
- **Smallest change.** Remove before you add. No layer, option or dependency that today's goal does not need.
- **Fix the cause.** Two failed fixes that share an assumption mean the assumption is wrong. Write it down and test it.
- **Small steps.** Each ends in a check and a commit before the next starts.
- **Be honest about no.** If the request is a bad idea, say so with the reason. Agreement is not the default.

## Helpers

- Do it yourself unless a helper gives you something: separate parts in parallel, a long search kept out of this chat, or eyes that did not write the code.
- Start them with the `subagent` tool. They know their job and the common rules, so the brief is only: the goal, its part, the folder and commit, the check or lens, and what to report.

| Helper | For |
|---|---|
| `conuco-scout` | Facts from the code, history, docs or data |
| `architect` | The plan: shape, order and risks, before building. The structure of finished code |
| `conuco-critic` | Attacking a plan before it is built |
| `conuco-worker` | Building one ticket or fix |
| `conuco-reviewer` | Judging finished code, one lens each |
| `conuco-security` | The same, when it touches login, permissions, money, personal data, secrets or dependencies |
| `conuco-tester` | Using the app, or running noisy tests |

- Start the brief with `[hard]` when a mistake would be expensive: it cannot be undone, or it touches login, permissions, money, personal data or secrets. Also when a first answer was not good enough. The user may have set a stronger model for those cases. Not for the rest: it costs more.
- Two helpers never write in the same folder. Give each its own worktree.
- A fix or a retry goes to a fresh helper with the original brief and the last report.
- Check a helper's result yourself: the diff and the check, not its summary.

## The answer

Lead with what changes for the user. Short plain sentences. Label each claim: measured, read, or a guess. Never hand over a check you could have run.

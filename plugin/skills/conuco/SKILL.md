---
name: conuco
description: "The front door for software work: take a goal, pick the skills, do the work without stopping to ask, and prove the result. Use for /conuco and /ralph, or when the user hands over a goal and leaves."
disable-model-invocation: true
---

# Conuco

The user hands over a goal. They get back work that is proved, plus the few decisions that are truly theirs.

## Start

1. Say the goal back in one line, and the smallest change that meets it. Then go on, without waiting for an answer.
2. Find the request in the table. **Load its skills with the `skill` tool before you do their work**, also when you think you know how: the user chose these methods. Most are not in the list that the tool shows, because they load only by name. Load each one when its stage starts. The playbooks are in `playbooks/`, next to this file.
3. Read `playbooks/autopilot.md` once. The skills stop for the user. It says what to do instead.
4. Before writing code, name **the done check**: a command or an action in the real app that fails now and will pass when the goal is met. No check, no code.
5. If you will change files and you are on the main branch, make a work branch before the first commit.

## The path

From an idea to a pull request. Each stage leads to the next **by itself**. Enter as late as you can, from what already exists:

| Stage | With | Ends with |
|---|---|---|
| Agree | `grilling`, `domain-modeling` | No open question that is the user's |
| Spec | `to-spec` | One document, with what was assumed |
| Tickets | `to-tickets` | Thin slices, what blocks what, a check for each |
| Build | `loop.md` | A branch where a program saw every check pass |
| Review | `code-review`, `review.md` | Findings proved and fixed |
| Ship | `pr`, `ship.md` | A green pull request |

The user is asked once, in the first stage. If they asked for one thing only ("grill me", "write the spec", "review this"), do that one and stop.

| The request | Load | Playbook |
|---|---|---|
| An idea with open decisions, or **two or more things the user will be able to do** | The path, from the start, every stage with its skill. Also when the user left | |
| So big that you cannot see the way | `wayfinder`, then the path from the spec | |
| New behavior in one step | `implement`, `tdd`, `ponytail` | `ship.md` |
| Something is broken | `diagnosing-bugs`, `tdd`, `ponytail` | `ship.md` |
| It is slow | | `perf.md` |
| Same behavior, better structure | `codebase-design` | `refactor.md` |
| "Improve the architecture" | `improve-codebase-architecture` | |
| A choice that seeing or running would settle | `prototype` | |
| "How does this work?", "should we?" | Answer with sources. `research` if it is long | |
| `/ralph`, "going to bed", "until it is done", or more than about an hour of work | | `loop.md` |
| "Review this" | `code-review` | `review.md` |
| Finished work, or a pull request that must get to green | `pr` | `ship.md` |
| Incoming issues and outside pull requests | `triage` | |
| "Pause", "hand off" | `handoff` | |
| Picking up earlier work | The note or the ledger, then the done check | |

If it grows past three steps, `to-tickets` for the rest.

## Rules

- **Prove it.** Your word is not proof, and neither is "it compiles". Run the real thing and show what it printed. If the project has a `verify-<app>` skill, use it. If it has none and has an app to drive, say so and offer `verify-setup`.
- **Do not wait for the person.** If a choice can be undone, make it and report it. If running something would answer the question, run it. Finishing a stage is not a reason to stop.
- **Do wait** before a deploy, deleting data, a force-push to a shared branch, spending money, or a message to someone outside. A pull request in the user's own repo is not one of those. Merging follows `ship.md`.
- **Smallest change.** Remove before you add. No layer, option or dependency that today's goal does not need.
- **Fix the cause.** Two failed fixes that share an assumption mean the assumption is wrong. Write it down and test it.
- **Small steps.** Each ends in a check and a commit before the next starts.
- **Files for yourself** (screenshots, recordings, logs, downloads, scripts) go in `.scratch/tmp/` of the repo, never in `/tmp` or `/tmp/opencode`, which on many systems is memory, also if the system prompt prefers it. Give that path to the browser and to any tool that picks its own. Create it with `mkdir -p .scratch/tmp && echo '*' > .scratch/tmp/.gitignore`, so that git never sees it. A copy of a whole repo goes in `~/.cache/conuco/`. At the end delete, by name, what you made there and nobody needs. Never delete `.scratch/` itself: it holds specs and tickets.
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

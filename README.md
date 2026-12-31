# Conuco

Hand over a goal to your coding agent. Get back a branch that is proved, not a promise.

Conuco is a plugin for [OpenCode](https://opencode.ai). A fresh agent does one step, a program runs the checks, and it repeats until they all pass and another agent cannot break the result.

**Early version.** Tried on small test repos, mostly on Linux. Read the diff of a branch before you merge it.

## Install

```bash
opencode plugin add github:Burocracia-Cero/b0-conuco
```

Restart OpenCode and type `/ralph status`. If it answers "No loop is running", it works.

You need OpenCode 2.6.7 or later with a model connected (the free ones run out quickly), `git` with your name and email set, and Linux, macOS or WSL (on macOS only the automatic tests have run; WSL is not tested yet).

| | |
|---|---|
| Update | `opencode plugin update github:Burocracia-Cero/b0-conuco` |
| Stay on one version | add `#v0.1.0` to the install line |
| Remove | `opencode plugin remove github:Burocracia-Cero/b0-conuco` |
| Remove what it saved | `rm -rf ~/.local/state/conuco`, with no loop running |
| Branches it made | `git branch --list 'ralph/*'`. They are your work, so nothing deletes them for you |

Nothing updates by itself, and nothing else on your computer is changed.

## First try

In any git repo with tests:

```text
/ralph add a --version flag that prints the version from package.json
```

It tells you what will count as done and gives you the chat back. When it ends, a message says what you have, what is not proved and what you must decide. The work is on a branch named `ralph/...`.

In a tiny repo this took 49 seconds, with Sonnet in the session and Haiku in the loop. It uses at least three sessions: the one you talk to, one that works and one that reviews. A long one stops at 12 rounds or 2 hours unless you ask for more.

## Commands

| | |
|---|---|
| `/conuco <goal>` | Works with you in the session. Picks a way of working (bug, feature, refactor, prototype...) and proves the result |
| `/ralph <goal>` | Works alone, in the background, until a program says it is done |
| `/ralph status`, `/ralph stop` | No model involved |
| `/catch-up` | What changed while you were away and what waits for you |

Two more skills wait until they are needed: `verify-setup` teaches the agent to drive your app like a person, and `correct` turns a repeated mistake into a check.

## How the loop decides

1. The model writes one check per step. Each must fail before the work starts.
2. A fresh agent works on the first check that fails. A program runs all of them again, every round.
3. A step that fails four times is set aside, and the rest goes on.
4. When all pass, a reviewer tries to break the result. A finding counts only if a command shows it.
5. If the goal contradicts itself or a login is missing, it tells you what it needs and does the rest.

## Choose the models

By default everything uses your session's model. To set one for each role, edit the entry in `~/.config/opencode/opencode.json`:

```json
{ "plugins": [{ "package": "github:Burocracia-Cero/b0-conuco", "options": { "worker": "provider/model", "reviewer": "provider/model" } }] }
```

A cheap worker with a strong session model works well: the session writes the checks, and those are what matter.

## What it may do on your computer

The loop works in its own copy of the repo and never merges. Git refuses to push from it, its file tools cannot write outside the copy, and whatever your own config forbids stays forbidden.

It is **not a sandbox**. Its shell commands run as you, like in any OpenCode session, and a determined agent could get around these rules. Use it in repos you trust.

## What comes next

A queue of tickets that runs at night in a sandbox, merging low-risk work by itself, as extras you turn on. Then the same commands on Claude Code.

## Develop

`npm test` runs the real OpenCode with a scripted model, in about half a minute. `bash test/install.sh` installs, uses and removes it in an empty home. Neither costs anything. Terms are in [GLOSSARY.md](GLOSSARY.md).

Ideas and text come from pstack, oh-my-claudecode and others: see [CREDITS.md](plugin/CREDITS.md). MIT license.

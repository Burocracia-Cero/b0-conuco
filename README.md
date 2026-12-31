# Conuco

Work made with a coding agent, proved and not just promised. The same on every computer, on OpenCode and on Claude Code.

Conuco does two things:

1. **It holds every change to one bar.** You work as always. If the agent changed files, your repo's own `check` runs before it may finish.
2. **It works alone when you want** (only on [OpenCode](https://opencode.ai) for now). It takes an idea to a pull request by itself, driving [Matt Pocock's skills](https://github.com/mattpocock/skills) with the autonomy of [pstack](https://github.com/cursor/plugins/tree/main/pstack). Every skill also works alone. It asks what only you can answer, once, at the start.

**Early version.** Tried on small test repos, mostly on Linux. Read the diff of a branch before you merge it.

## Install

Paste this. It installs on the ones you have, and running it again changes nothing:

```bash
r=Burocracia-Cero/b0-conuco
if command -v opencode >/dev/null; then opencode plugin add github:$r; fi
if command -v claude >/dev/null; then claude plugin install conuco --marketplace $r; fi
```

Restart them. In OpenCode, type `/ralph status`. If it answers "No loop is running", it works.

For Claude Code you need version 2.1.358 or later and Node 22 or later. For OpenCode you need version 2.6.7 or later with a model connected (the free ones run out quickly), `git` with your name and email set, and Linux, macOS or WSL (on macOS only the automatic tests have run; WSL is not tested yet).

| | |
|---|---|
| Update | `opencode plugin update github:Burocracia-Cero/b0-conuco`. If it says "not configured", try again in a few seconds<br>`claude plugin update conuco@b0-conuco` |
| Go back after a bad release | remove it, and install with `#v0.4.0` at the end of the address. It will not tell you about new versions |
| Remove | `opencode plugin remove github:Burocracia-Cero/b0-conuco`<br>`claude plugin marketplace remove b0-conuco` |
| Remove what it saved | `rm -rf ~/.local/state/conuco`, with no loop running |
| Branches it made | `git branch --list 'ralph/*'`. They are your work, so nothing deletes them for you |

Nothing updates by itself, and nothing else on your computer is changed.

## The bar

Give your repo a task named `check` that runs its quick tests, in the file it already uses: `package.json`, `Makefile`, `justfile` or `mise.toml`.

```json
"scripts": { "check": "npm run lint && npm test" }
```

| What happens | What Conuco does |
|---|---|
| The agent only answered | Nothing |
| It changed files and `check` passes | Nothing |
| `check` fails | Sends it back to fix it, at most three times |
| It cannot fix it, or it failed before | Once it has seen the failure, the agent may end with `Not proved: ...` and the reason |
| It insists | Conuco has the last word: `Not proved: ... still fails`. `claude -p` does not print it in plain text |
| The agent changed the `check` task itself | Does not run it, and tells you to look. It runs again from your next message on |
| You changed the files, not the agent | Nothing, if you did it between its turns |
| The repo has no `check` | Says so, once |
| A branch is about to reach main | Asks once for its proof: a test that failed before for a bug, a review by another agent, and so on |

It runs after every change, so keep it under two minutes. To hold people without Conuco to the same bar, run the same command in CI. On a free GitHub plan, a private repo shows a red check but does not block the merge.

It is **a strong habit, not a wall**. If you interrupt the agent, nothing runs. It knows your `check`, not whether your tests are good, nor whether the agent edited a script that `check` calls.

## First try

This part and the rest are for OpenCode.

In any git repo with tests:

```text
/ralph add a --version flag that prints the version from package.json
```

It tells you what will count as done and gives you the chat back. When it ends, a message says what you have, what is not proved and what you must decide. The work is on a branch named `ralph/...`.

In a tiny repo this took 49 seconds, with Sonnet in the session and Haiku in the loop. It uses at least three sessions: the one you talk to, one that works and one that reviews. A long one stops at 12 rounds or 2 hours unless you ask for more.

## From an idea to a pull request

`/conuco <goal>` drives the skills one after another, without stopping:

| Stage | Skills | What happens |
|---|---|---|
| **Agree** | `grilling`, `domain-modeling` | Looks up the facts, decides what can be undone, and asks you the rest in one round, each with a recommended answer. "Yes to all" is enough |
| **Spec** | `to-spec` | Writes what was agreed, and what it assumed |
| **Tickets** | `to-tickets` | Thin pieces that can each be tried. Another agent attacks the plan |
| **Build** | `tdd`, `ponytail`, or those of the ticket | A fresh agent for each ticket. A program checks |
| **Review** | `code-review` | Agents that did not write the code try to break it |
| **Ship** | `pr`, `humanizer` | Opens the pull request with the evidence and stays with it until it is green. You merge |

A small goal skips to the work. If you say you are leaving, it does not ask: it takes its own recommendations and lists them as assumed. It also starts from what you have: `/conuco go on from this spec`.

## Or one skill at a time

Every skill is also a command, with the text of its author, word for word. Used this way it **stops where the author wanted your opinion**:

```text
/grill-me            /to-spec             /to-tickets          /implement
/diagnosing-bugs     /prototype           /code-review         /triage
/wayfinder           /improve-codebase-architecture            /ponytail
```

Type `/` to see them all. `/ask-matt` tells you which one fits.

| From | What comes with Conuco |
|---|---|
| [Matt Pocock](https://github.com/mattpocock/skills) | The 27 skills of his plugin: the method |
| [ponytail](https://github.com/DietrichGebert/ponytail) | The smallest change that is complete |
| [humanizer](https://github.com/blader/humanizer) | Prose that does not sound like a machine |

**Do you have them already?** Yours win: Conuco uses your copy of each skill and your own commands. Nothing is written to your skills folder. If you do not have them, the descriptions of 11 of Matt's skills are added to every session, as he set them: about 540 tokens. The others wait until they are called.

## Commands

| | |
|---|---|
| `/conuco <goal>` | From an idea to a pull request, or from wherever you are |
| `/to-spec`, `/code-review`... | One skill, with its own pauses |
| `/ralph <goal>` | Works alone, in the background, until a program says it is done |
| `/ralph status`, `/ralph stop` | No model involved |
| `/catch-up` | What changed while you were away and what waits for you |

Two more skills of Conuco wait until they are needed: `verify-setup` teaches the agent to drive your app like a person, and `correct` turns a repeated mistake into a check and looks back at a session.

## How the loop decides

1. The model writes one check per step. Each must fail before the work starts.
2. A fresh agent works on the first check that fails. A program runs all of them again, every round.
3. A step that fails four times is set aside, and the rest goes on.
4. When all pass, a reviewer tries to break the result. A finding counts only if a command shows it.
5. If the goal contradicts itself or a login is missing, it tells you what it needs and does the rest.

## The helpers

Seven agents, each for something the main session should not do alone:

| Agent | What it does | Files |
|---|---|---|
| `conuco-scout` | Finds facts in the code, its history, official docs or data, with sources | reads |
| `architect` | Makes the plan before building: shape, order and risks. Checks the structure of finished code | reads |
| `conuco-critic` | Attacks the plan before it is built | reads |
| `conuco-worker` | Builds one ticket, test first | writes |
| `conuco-reviewer` | Judges finished code through one lens: spec, standards, break it, speed or docs | reads |
| `conuco-security` | Attacks what touches login, money, personal data, secrets or outside input | reads |
| `conuco-tester` | Uses the app like a person, or runs the tests and tells only what failed | reads |

Conuco calls them by itself. The ones that read cannot use the file editing tools, and none can publish. They can run commands, so this is a guard rail, not a wall.

## Choose the models

By default everything uses your session's model. To set one for each role, edit the entry in `~/.config/opencode/opencode.json`. Name only the ones you want to change:

```json
{ "plugins": [{ "package": "github:Burocracia-Cero/b0-conuco", "options": { "worker": "provider/model", "reviewer": "provider/model", "scout": "provider/cheap-model" } }] }
```

The roles are `scout`, `architect`, `critic`, `worker`, `reviewer`, `security` and `tester`. `worker` and `reviewer` are also the ones of the loop. Add `-hard` to a role for its difficult cases: what cannot be undone, or touches login, money, personal data or secrets. The effort goes after `#`. For example, with Claude:

```json
"options": {
  "architect": "claude-agent/opus#high",   "architect-hard": "claude-agent/opus#xhigh",
  "security":  "claude-agent/opus#high",   "security-hard":  "claude-agent/opus#xhigh",
  "critic":    "claude-agent/opus#high",
  "reviewer":  "claude-agent/sonnet#high", "reviewer-hard":  "claude-agent/opus#high",
  "worker":    "claude-agent/sonnet#medium",
  "scout":     "claude-agent/haiku",       "tester":         "claude-agent/haiku"
}
```

Spend where a mistake is expensive and few words are read: the plan, the attack on the plan, and security. A cheap worker with a strong session model works well: the session writes the checks, and those are what matter.

## What it may do on your computer

The loop works in its own copy of the repo and never merges. Git refuses to push from it, its file tools cannot write outside the copy, and whatever your own config forbids stays forbidden.

It is **not a sandbox**. Its shell commands run as you, like in any OpenCode session, and a determined agent could get around these rules. Use it in repos you trust.

## What comes next

A queue of tickets that runs at night in a sandbox, merging low-risk work by itself, as extras you turn on. Before that: `/conuco` and `/ralph` on Claude Code, and a notice when there is a new version.

## Develop

`npm test` runs the real OpenCode with a scripted model, in about a minute. `bash test/install.sh` installs, uses and removes it in an empty home. Neither costs anything. Terms are in [GLOSSARY.md](GLOSSARY.md).

`node scripts/vendor.mjs` brings the skills of other authors again, at the commit in `plugin/vendor/sources.json`. With `--check` it changes nothing and lists the newer commits of each source that touch the skills we copy.

Ideas and text come from Matt Pocock's skills, pstack, ponytail, humanizer, super-board, oh-my-claudecode and others: see [CREDITS.md](plugin/CREDITS.md). MIT license.

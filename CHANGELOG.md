# Changelog

## 0.4.0

- **The Quality Bar, in every session, on OpenCode and on Claude Code.** When a turn ends and files changed, Conuco runs the repo's own `check`. If it fails, the agent goes back to fix it, at most three times, or says what is not proved. No command to type. A question costs nothing.
- The first time a branch is about to reach main (`gh pr create`, `gh pr merge`, a push to main), the agent is asked for the proof of that kind of change. Not if only text or images changed.
- Conuco installs on Claude Code. For now it brings only the Quality Bar: `/conuco`, `/ralph` and the skills are still only for OpenCode.

## 0.3.0

- Matt Pocock's 27 skills, `ponytail` and `humanizer` come with Conuco, word for word, and each one is a command: `/grill-me`, `/to-spec`, `/code-review`... Yours win if you have them.
- `/conuco` now drives those skills instead of its own rewritten version. 11 of its 16 playbooks are gone.
- In a loop, a step can name the skills that its agent loads. The ones that interview are refused where nobody can answer.
- Agents keep their screenshots, logs and scripts in `.scratch/tmp/`, which ignores itself in git, instead of `/tmp`, which on many systems is memory.
- Fixed: if Conuco was turned on in a project file that is not in git, a loop ran without its limits (no push, no writing outside its copy). Now it does not start, and says why. An install with `opencode plugin add` was never affected.

## 0.2.0

- `/conuco` now covers the whole way from an idea to a pull request and goes from stage to stage by itself: align, spec, tickets, loop, review, ship. It asks once, at the start.
- New playbooks: align, spec, tickets, map, design, review, triage, perf. The others were rewritten with Matt Pocock's method.
- Seven helpers with their own role, permissions and model: scout, architect, critic, worker, reviewer, security and tester. Each can have a stronger model for difficult cases (`-hard`).
- In a loop, a step can carry its ticket and name the steps that block it.

## 0.1.0

First version, for OpenCode: `/conuco`, `/ralph`, `/catch-up` and four skills.

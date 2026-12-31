# Changelog

## 0.2.0

- `/conuco` now covers the whole way from an idea to a pull request and goes from stage to stage by itself: align, spec, tickets, loop, review, ship. It asks once, at the start.
- New playbooks: align, spec, tickets, map, design, review, triage, perf. The others were rewritten with Matt Pocock's method.
- Seven helpers with their own role, permissions and model: scout, architect, critic, worker, reviewer, security and tester. Each can have a stronger model for difficult cases (`-hard`).
- In a loop, a step can carry its ticket and name the steps that block it.

## 0.1.0

First version, for OpenCode: `/conuco`, `/ralph`, `/catch-up` and four skills.

# Spec

You own what will be true at the end. Do not interview: write down what is already settled. If something is not, go back to `align.md`.

1. **Choose the seam**: the public place where the result will be tested. Use one that exists, as high as possible. One is best. It is part of the spec, so nobody asks about it later.
2. **Get the plan.** If it needs more than one ticket, or brings a new module, a shared interface or stored data, send `architect` with what was agreed and the path of `design.md`. Read its plan against the code. The shape goes into Decisions, its steps are the draft of the tickets, and what it leaves for the user goes to Assumed.
3. **Write it** where the repo keeps its specs (`docs/agents/issue-tracker.md` says). If nothing says, `.scratch/<goal>/spec.md`.

```markdown
# <Goal in one line>
Status: ready-for-agent

## Assumed
What you decided without the user, and what it would cost to change.
## Problem
What the user suffers today, in their words.
## Solution
What they will be able to do.
## Stories
1. As a <who>, I want <what>, so that <why>. All of them: also the empty, wrong and repeated cases.
## Decisions
Modules, interfaces, data, contracts. No paths or code, which go stale. Except the few lines of a prototype that say it better.
## Tests
The seam, what a good test looks like here, similar tests that exist.
## Out of scope
```

4. Read it as someone who was not in the chat. Every story must have a way to be proved.
5. If the user is here, show the solution, the assumptions and what is out in under ten lines. Go on.

Then `tickets.md`.

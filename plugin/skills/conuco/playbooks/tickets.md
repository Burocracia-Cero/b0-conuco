# Tickets

You own the order. A ticket is one thing a fresh agent can finish and prove.

1. **Make the change easy first.** If the code needs reshaping, that is the first ticket.
2. **Cut vertically.** Start from the steps of `architect`, if there is a plan. Each ticket is a thin but complete path through every layer, that somebody could try. Never "the database", then "the screen".
3. **Name what blocks what.** Only real blocks: no ticket waits just because it comes later.
4. **A wide change is the exception** (renaming something used everywhere). Add the new form next to the old; move the callers in batches, a ticket each, tests green after every one; delete the old form last.
5. **Write each one** next to the spec, `issues/NN-title.md`, or where `docs/agents/issue-tracker.md` says. Publish to GitHub or another service only if that file says so.

```markdown
# <The result, not the task>
Status: ready-for-agent
Blocked by: 01

**What to build:** what the user can do after it.
**Check:** the command that proves it
**Do not:** what stays as it is
```

6. **Have it attacked** if there are four tickets or more, or something that cannot be undone. Give `conuco-critic` the spec, the tickets and the checks. Look at each point yourself: fix what is real, say why not to the rest. A second time only if the plan changed a lot. Never a third.
7. **Look at the list once more**: too big for one session, split; cannot be proved alone, join. Do not ask the user to approve it. Show the titles in one message and go on.

## Build them

One branch for the whole spec, as one loop. Follow `loop.md`:

- each ticket is a step, blockers first: `title` is the ticket's title, `brief` the absolute path of its file, `after` the titles that block it;
- `goal` is the spec's solution, plus the absolute path of the spec;
- more than 15 tickets: the next ones go in with `resume` when the loop ends.

A fresh agent builds each ticket. If one cannot be done, those that need it wait and the rest goes on. When the loop ends, set the `Status` of each ticket, then `review.md` and `ship.md`, without waiting to be asked.

# Loop (Ralph)

You own the definition of done. The program owns the loop. Your job is to write checks that cannot be fooled.

1. **Has it earned the loop?** All three must be true. If not, do one step by hand first, while the user is here.
   - You have seen the project's checks run and pass in this folder.
   - You can prove the goal with commands. If it can only be judged by eye, use the `prototype` skill.
   - The goal does not need a login, a payment or a decision that only the user has.
2. **Read the code the goal touches.** Do not write checks from the request alone.
3. **Write the steps**, riskiest first, each small enough for one round. The title is a result ("An unknown status prints nothing"), not a task ("Handle statuses"). Put in `after` the steps it cannot start without, and in `brief` what a fresh agent needs to know, or the path of its ticket. From a list of tickets, each ticket is a step, blockers first, and `goal` is the solution of the spec plus its absolute path. More than 15: the next ones go in with `resume`.
   - `skills` names what its agent loads. Nobody is there to answer, so never one that interviews.

| Kind of ticket | `skills` |
|---|---|
| Something is broken | `diagnosing-bugs`, `tdd`, `ponytail` |
| New behavior | `tdd`, `ponytail`. That is what you get if you write nothing |
| It also adds a module or a shared interface | the same and `codebase-design` |
| Same behavior, better structure | `codebase-design`, `ponytail` |
| Only text, or only settings | `[]` |

4. **Write one check per step.** It must fail now and pass only when the step is really done.
   - Test behavior from outside: run the command, call the endpoint, drive the page. A `grep` for a function name is not a check.
   - Include the case that a lazy solution would miss: the empty list, the second page, the partial match, the option written another way (`--x=1`) or with its value missing.
   - Longer than one line? Put it in a file in `~/.local/state/conuco/checks/<goal>/` and call it by its absolute path. The loop's file tools cannot edit it there.
   - Run each check now, and read why it fails. A typo also fails. So does a check that contradicts itself: read it once as if the work were done, and see that it could pass.
5. **Tell the user in at most five lines** what will count as done and the limits. If they are here and it is reversible, do not wait for a yes.
6. **Call `ralph_start`** with the goal, steps, the repo check, `minutes: 480, rounds: 30` if the user leaves for the night, and `setup` if a new copy of the repo needs one (`npm ci`, a `.env`). If it refuses, fix what it says. Never weaken a check to get past it. It answers why each check fails now: read that.
7. **End your turn.** A message arrives when the loop ends.
8. **When it ends:**
   - `done`: use the result yourself, in a temporary worktree (`git worktree add --detach ~/.cache/conuco/<goal>`), in ways the checks did not. A gap that is part of the goal is not a question for the user: write a check for it and call `ralph_start` with `resume`, at most twice. Earlier steps stay in force. Then go on, below.
   - `needs-you`: an agent showed that the goal or a check is wrong, or a model cannot be used. If a check is wrong, say what you measured, correct it, keep its title and resume. Never change one only to finish.
   - `stuck` (a step failed four times; the others were still done), `out-of-rounds`, `out-of-time`, `stopped`: read the ledger and the branch before you suggest what to do.

   - `crashed`: Conuco or git failed, not the work. The message says where the uncommitted work is. Fix the cause, then resume.

To resume a loop that a restart cut off, call `ralph_start` with its id, its goal and `steps: []`.

**Going on.** The loop works on its own branch and never merges. If it came from `/conuco` or a list of tickets, set the status of each ticket and do `review.md` and `ship.md` now, by yourself. After a plain `/ralph`, stop at the branch and offer them. The last thing is always the `catch-up` skill.

This loop is not a locked box: its agents run with the user's own access to this computer. For a repo you do not trust, do not use it.

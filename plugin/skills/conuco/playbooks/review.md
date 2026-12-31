# Review

You own the verdict on a change: this branch, a pull request, or the work since a commit.

Load `code-review`. It has the steps and the list of smells. This file adds who does it, more lenses, and what happens after.

1. **Fix the starting point.** The commit the user named, or where the branch left main. Check that the diff is not empty. Find what was asked: the spec, the ticket, the commit messages.
2. **Start the reviewers at the same time.** They did not write the code and do not see each other's report. Give each the diff command, what was asked and its lens. Not your opinion. The one with **standards** also gets the smells of `code-review`.

| Always | `conuco-reviewer` with the lens **spec**, another with **standards**, another with **break it** |
|---|---|
| It touches login, permissions, money, personal data, secrets, outside input or dependencies | `conuco-security` |
| There is something to see or use | `conuco-tester` |
| New modules or a shared interface changed | `architect`, for its structure |
| Loops over data, queries, rendering | the lens **speed** |
| Commands, options, files or names changed | the lens **docs** |

For a change of a few lines, one with **break it** is enough. If the repo has no written rules, skip **standards** and look for smells yourself.

A loop that ended `done` already had **spec** and **break it** on that commit. Skip those two.

3. **Check each finding yourself.** Run its command. A defect that no command shows is a doubt, not a defect.
4. **Name the one fact** that makes this change safe, and prove it by running the real code.
5. **Fix what is real**: defects with a check first, broken rules, and smells only when the fix makes the code smaller. One round of fixes, then run the checks again. If the user only asked for a review, or it is somebody else's pull request, change nothing and post nothing.

Report the reviewers separately, so one does not hide another. "No findings" is a good result.

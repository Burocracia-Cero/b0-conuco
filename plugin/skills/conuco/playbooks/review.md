# Review

You own the verdict on a change: this branch, a pull request, or the work since a commit.

1. **Fix the starting point.** The commit the user named, or where the branch left main. Check that the diff is not empty. Find what was asked: the spec, the ticket, the commit messages.
2. **Start fresh helpers at the same time**, who did not write the code and do not see each other's report. Give them the diff command, not your opinion.

| Reviewer | Looks for |
|---|---|
| **Spec** | What was asked and is missing or partial. What nobody asked for. What looks right and is not. Quotes the line of the spec |
| **Standards** | What breaks a rule the repo has written down, quoting it. Then smells, as opinions: unclear names, repeated logic, one change scattered over many files, layers for a need nobody has. The repo's rules win. Skip what a linter checks |
| **Break it** | Makes it fail, with a command. Also far from the diff: what an API returns, stored data, another program that reads it, settings, code that runs later |

A loop that ended `done` already had Spec and Break it on that commit. Run only Standards.

3. **Check each finding yourself.** Run its command. A defect that no command shows is a doubt, not a defect.
4. **Name the one fact** that makes this change safe, and prove it by running the real code.
5. **Fix what is real**: defects with a check first, broken rules, and smells only when the fix makes the code smaller. One round of fixes, then run the checks again. If the user only asked for a review, or it is somebody else's pull request, change nothing and post nothing.

Report the reviewers separately, so one does not hide another. "No findings" is a good result.

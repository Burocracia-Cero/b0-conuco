# Pause and pick up

**Pause.** Only when asked.
1. Finish or undo the current step. Start nothing new. `/ralph stop` for a running loop.
2. Commit what is left as one `wip:` commit on the work branch. If it is broken, say so in the message. Do not push.
3. Write a note outside the repo, for an agent that knows nothing: date and time, goal, done check, what is proved, what is half done, next action, traps, and which playbook to follow. Point to the spec, tickets and commits, do not copy them. No secrets.

**Pick up.**
1. Read the note or the loop's ledger, then `git log` and the diff. What the note says was true then: look at the branches and pull requests now.
2. Run the done check. That tells you where things are, whatever the note says.
3. Go on from the first thing that fails. Do not redo what passes.

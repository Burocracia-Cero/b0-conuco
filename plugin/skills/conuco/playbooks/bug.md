# Bug

You own the cause. No theory until one command fails because of this bug.

1. **Build that command.** This is most of the work. Try in this order: a failing test; a request to the running app; the command line with a fixed input; a browser script; a recorded real request played again; the smallest piece of the system that shows it; thousands of random inputs; `git bisect`; old version against new. It must fail with the **user's symptom**, not a similar one, in seconds, and the same way every time.
   - It fails only sometimes: repeat it, add load, narrow the timing, until it fails often enough to measure.
   - You cannot make it fail: say what you tried and what you need from the user. Do not guess a fix.
2. **Make it small.** Take away input, settings and steps one at a time while it still fails.
3. **Write three to five possible causes**, most likely first. Each predicts something: "if it is X, changing Y makes it go away". Show the list and go on.
4. **Test one prediction at a time**, changing one thing. A debugger before logs. Mark every log you add with the same tag, such as `[DEBUG-a4f2]`. Hide secrets in what you show.
   - Two failed fixes share an assumption. Write it down and test that.
5. **Write the test before the fix**, where the bug really happens. If no place can hold that test, or the bug came back after three fixes, the problem is the shape: `design.md`.
6. **Fix the cause** with the smallest change. Run the test, the command from step 1 on the original case, and the repo checks.
7. Take out the tagged logs and every change that did not matter. Look for the same mistake elsewhere. If it has happened before, use the `correct` skill.
8. `ship.md`. The cause goes in the commit message.

If it is slow, not wrong: `perf.md`.

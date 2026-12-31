# Feature

You own the design. For one step, or a few. For more, `align.md` and then `spec.md`.

1. Read the code it touches, up to the place the user sees. Use the words of `GLOSSARY.md` and respect `docs/adr/`.
2. **Write the done check** before the code. For a screen, that is a path through the running app.
3. **Name the data first**: the types or tables, and who owns each piece of state. If a new interface is needed, `design.md`.
4. **Choose the seam** where you will test: public, existing if possible, as high as possible.
5. **One thin slice at a time**: a failing test, just enough code to pass it, commit. Then the next. Never all the tests first.
   - Expected values come from the request or a worked example, never from the code's own formula.
   - Replace only what is outside your control: another company's API, the clock, chance. What the replacement answers comes from a real answer.
   - A test that breaks when only the inside changes is a bad test.
6. **Use it as the user would**, with empty, wrong and repeated input. Save a screenshot or the output.
7. Read the whole diff as a stranger. Now tidy up, with tests green. Delete what the goal did not need.
8. `ship.md`.

It grows past three steps or about an hour: stop, write `tickets.md` for the rest and go on from there.

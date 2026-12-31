# Refactor

You own the promise that nothing changes for the user. Load `codebase-design` and `ponytail`.

1. **Pin the behavior first.** Write a test or record real outputs of the current code. Types and lint are not a pin.
2. Say what the structure should be if it were built today, and what gets simpler to read. If nothing does, stop here.
3. Delete dead code and one-use wrappers before adding anything.
4. Move in small steps, with the pin passing after each. Change every caller and delete the old way in the same go. Too many callers for that: the expand and contract of `to-tickets`.
5. When the new interface has tests, delete the old tests of what is now inside it.
6. Search for old names in text, config and docs. Renames miss those.
7. Compare old and new outputs on real input.
8. A bug or a missing feature found on the way goes in its own change.
9. `ship.md`.

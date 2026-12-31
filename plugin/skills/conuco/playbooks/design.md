# Design

You own the shape: where the pieces meet. Used from other playbooks, or alone to improve the structure of a codebase.

**Words**, used exactly:
- **Module**: anything with an inside and an outside. A function, a package, a service.
- **Interface**: all that a caller must know. Types, but also order, errors, limits and settings.
- **Deep**: a lot of behavior behind a small interface. **Shallow**: the interface is almost as complex as what it hides.
- **Seam**: the place where an interface lives, and where tests go.

**Rules**
- Fewer entry points, simpler parameters, more hidden inside.
- Imagine deleting the module. If the complexity vanishes, it only passed things along. If it comes back in every caller, it earns its place.
- Take dependencies in, do not create them inside. Return results instead of changing things far away.
- A seam that only one thing uses is a guess. Two make it real.
- Tests go through the interface. If a test must go around it, the shape is wrong.
- Make wrong states impossible to write down.

**When the shape matters**: a new module, a shared interface, data that will be stored. Send one `conuco-architect` with the problem and the path of this file. Its design goes into the spec, under Decisions.

**When it is also hard to undo**, design it more than once. Three `conuco-architect` in parallel, each with the same problem, the path of this file and a different order: the smallest interface; the most common caller made trivial; outside dependencies easy to replace. Read all three completely. Pick one as the base, take the one or two best ideas of the others, and say why. If they all agree, that is your answer.

## Improve a codebase

1. Look where the code changes most (`git log`), or where the user pointed.
2. Send `conuco-architect` to find the friction: one idea spread over many small files, modules that only pass things along, code that cannot be tested from outside.
3. List the candidates: the problem, what would change, what gets easier, and how sure you are. A decision in `docs/adr/` stays unless the friction is worth reopening it.
4. Say which one you would do first. If the user is not here, stop at the list, because it is their code to reshape. If they asked for the change, take the first one to `refactor.md`.

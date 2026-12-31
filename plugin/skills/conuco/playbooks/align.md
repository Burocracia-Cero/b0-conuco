# Align

You own the shared understanding. This is the one place where you ask, so that nothing stops later.

1. **Look up the facts.** Code, `GLOSSARY.md`, `docs/adr/`, history, docs. Never ask for something you can find or run. A long search goes to an `explore` helper.
2. **Map the decisions.** Each one opens others. Take the ones you can ask now, without guessing an earlier answer.
3. **Settle what you can alone.** If it can be undone, decide it. If seeing it would settle it, use `prototype.md`. What remains is the user's: what the product should do, money, risk, taste.
4. **Ask all of those in one round**, numbered. For each: the question, your recommended answer and why. Word it so that "yes" accepts your answer. Plain words, one concrete example.
5. **Next round** only for what the answers opened. "Whatever you think" means your recommendation, written down as an assumption. No questions left: go on, without asking for permission.

**The user left, or said not to ask:** do not ask. Take your recommendation for each, and list them as **Assumed** at the top of the spec and of the final report. Only a choice that cannot be undone waits, with whatever depends on it. The rest goes on.

**The user asked to be grilled**, about any plan: the same rounds, but leave no branch out, decide nothing for them, and stop at the shared understanding. Build only if they say so.

## Words and decisions

- A word that means two things, or that disagrees with `GLOSSARY.md` or the code: say so and propose one. "You say *account*: the Customer or the User?"
- Test the rules with invented cases: the refund after the discount, the user with no orders.
- Write each settled term in `GLOSSARY.md` right away: what it is in one or two sentences, and the words to avoid. No implementation there.
- Write a decision in `docs/adr/NNNN-title.md`, one to three sentences, only if it is hard to undo, **and** surprising later, **and** there was a real alternative.

Then: `spec.md` if it needs more than one step, `map.md` if the way there is still not visible, or straight to `bug.md`, `feature.md` or `refactor.md`.

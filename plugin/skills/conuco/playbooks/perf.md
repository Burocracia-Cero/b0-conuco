# Slow

You own the measurement. No number, no change.

1. **Measure what the user feels**, with realistic data. One command that prints one number. Run it several times and use the middle one. Know how much it varies.
2. **Test the ruler**: a case that should be fast must come out fast, and errors must not count as speed.
3. Write down the number now, the target, and the tests that must keep passing.
4. **Find where the time goes** with a profiler, a trace or the query plan, not by reading.
5. **Try in this order**: do not do it; do it once; do it less; do it later; do it at the same time as something else; do it cheaper. Stop at the target.
6. **One change, one measurement.** Better than the variation and tests green: commit. Anything else: undo it completely. Write each try down, also the failed ones.
7. After several failures in a row, the idea about the cause is wrong. Measure again from step 4.
8. `ship.md`, with the number before and after.

For a night of it, make the target the check and use `loop.md`.

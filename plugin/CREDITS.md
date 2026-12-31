# Credits

- **[pstack](https://github.com/cursor/plugins/tree/main/pstack)** by Lauren Tan (poteto), MIT, read at `af458a9` and `6806285`. What makes it go on alone: the front door with playbooks, "never block on the human", the rules for helpers, the autonomous run, looking after a pull request (babysit), comparing several designs (arena), proving the one safe fact (blast-radius, interrogate), `perf` (perf-issue, hillclimb), and the skills behind `verify-setup` (create-verification-skill), `catch-up` (ketchup) and `correct`. Rewritten and shortened for OpenCode.
- **[Skills](https://github.com/mattpocock/skills)** by Matt Pocock, MIT. All 27 of his plugin are in `vendor/matt`, word for word, at `558baad`. They are the method of `/conuco`: how it asks, writes the spec, cuts the tickets, tests, debugs and reviews. Conuco adds only when to use each one, and what to do where he waits for a yes.
- **[ponytail](https://github.com/DietrichGebert/ponytail)** by Dietrich Gebert, MIT. The skill `ponytail` is in `vendor/ponytail`, word for word, at `c018488`. The agents that build use it, for the smallest change that is complete.
- **[humanizer](https://github.com/blader/humanizer)** by Siqi Chen, MIT. In `vendor/humanizer`, word for word, at `4440bf2`. For the text of pull requests.
- **[super-board](https://github.com/EricTechPro/super-board)** by Eric Tech, MIT, read at `d0b7d5a` and `4e82a63`. How to put them together: each kind of ticket has its chain of skills, a ticket can name others, the ones that interview are forbidden where nobody can answer, and all are checked before the work starts. No code was copied.
- **[oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode)** by Yeachan Heo, MIT, read at `3531abcce7`. `ralph` and `ralph loop`: a fresh session per round, checks run by a program, a separate reviewer. Its 19 agents were the starting point of our seven (read again at `3531abc`): among others the critic's predictions and pre-mortem, the verifier's "no claim without fresh output", and the tracer's search for evidence against. No code or text was copied.
- The name and the first form of the loop come from Geoffrey Huntley's [Ralph](https://ghuntley.com/ralph/).

## License of pstack

MIT License

Copyright (c) 2026 Lauren Tan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

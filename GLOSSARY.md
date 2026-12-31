# Conuco

A public agent harness that takes a software change from an idea to a merged pull request, that anyone can install on their own Machines.

## Language

**Conuco**:
The harness in this repo: the skills, agents, permissions and engine that agents work with. Published as `b0-conuco`.
_Avoid_: AI config, AI dotfiles, setup

**Host**:
The program an agent session runs in: OpenCode or Claude Code.
_Avoid_: runtime, agent, client

**Machine**:
A computer where **Conuco** is installed, on one **Host** or both.
_Avoid_: device, node, environment

**Quality Bar**:
What must be proved before a change counts as finished. It is the same on every **Machine** and **Host**, however the change was asked for.
_Avoid_: standards, guidelines, definition of done

**User**:
Whoever installs **Conuco** and hands it goals.
_Avoid_: owner, person, operator

**Role**:
One of the seven helpers that **Conuco** starts, with its own job, permissions and model.
_Avoid_: persona, profile, bot

**Extra**:
A part of **Conuco** that does nothing until the **User** turns it on, such as the night queue.
_Avoid_: addon, module, plugin

**Model Gateway**:
A single endpoint that gives a **Host** access to models from several subscriptions.
_Avoid_: proxy, router, provider

**Loop**:
One goal worked on in rounds until a program sees every **Check** pass and a review finds nothing it can reproduce. Started with `/ralph`.
_Avoid_: autopilot, autonomous run, goal mode

**Check**:
A command that fails before the work and passes when a step is really done. A program runs it, never the agent that wrote the code.
_Avoid_: acceptance criterion, verify, gate, predicate

**Repo Check**:
The project's own tests. Unlike a **Check**, it must pass before the work and after it.
_Avoid_: CI, verify

**Ledger**:
The file where a **Loop** writes what happened, one line per event.
_Avoid_: log, history, transcript

**Engine**:
The part of **Conuco** that runs a **Loop** for each ticket of a queue without a person watching.
_Avoid_: orchestrator, board, factory

**Merge Gate**:
The deterministic check that decides whether a pull request merges by itself, waits for a person or goes back. Without it, only the **User** merges.
_Avoid_: auto-merge, approval, review

**Risk Level**:
How bad the damage would be if a change is wrong: Low, Medium or High. It decides the proof the **Merge Gate** asks for and who merges.
_Avoid_: priority, tier, severity, size

**Source**:
A public project **Conuco** takes ideas, text or code from, always credited with its license.
_Avoid_: inspiration, reference, dependency

**Home**:
The author's own private repo, with everything that reveals a client, an account or a server. **Conuco** works without it and never names its content.
_Avoid_: private config, vault

// The Ralph loop: fresh agent, one step, a program checks, repeat.
// Ideas from oh-my-claudecode's `ralph loop` and pstack's "Autonomous run". See CREDITS.md.
//
// This file knows nothing about OpenCode. Everything it touches comes in through `io`:
//   io.run(command)            -> { code, out, late? }   runs in the work folder; late: it had to be stopped
//   io.runAtBase(command)      -> { code, out }   the same, on the code before the work
//   io.agent(role, prompt, ms) -> text            a fresh session; throws ProviderError if the model did not answer
//   io.commit(message)         -> boolean         false when there was nothing to commit
//   io.discard()                                  back to the last commit() of this loop, whatever an agent did to git
//   io.fresh()                 -> { code, out }   removes ignored files too and runs the setup again
//   io.save(steps)                                keeps the steps the review added, for a later resume
//   io.changedTests()          -> string[]        existing tests that were edited or deleted
//   io.diff()                  -> string          what changed, and how to read the rest of it
//   io.log(event, data)        io.now()           io.sleep(ms)        io.stopped() -> boolean

export class ProviderError extends Error { constructor(message, fatal = false) { super(message); this.fatal = fatal } }

export const LIMITS = { rounds: 12, minutes: 120, tries: 4, reviews: 2, maxRounds: 40, maxMinutes: 600 }

const tail = (s, n = 1800) => String(s).trim().slice(-n)
const flat = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

/** Refuses a contract that could "finish" without proving anything. Returns a list of problems. */
export async function preflight({ goal, steps, check, resume }, io) {
  const bad = [], why = []
  if (!goal?.trim()) bad.push("the goal is empty")
  if (!steps?.length) bad.push("there are no steps")
  for (const [i, s] of (steps ?? []).entries()) {
    if (!s.title?.trim() || !s.check?.trim()) { bad.push("a step has no title or no check"); continue }
    for (const a of s.after ?? []) if (!steps.slice(0, i).some((x) => x.title === a)) bad.push(`"${s.title}" comes after "${a}", which is not the title of an earlier step`)
    const r = await io.run(s.check)
    if (r.code !== 0) why.push(`"${s.title}" fails now with exit code ${r.code}: ${tail(r.out, 300) || "(no output)"}`)
    if (r.late) bad.push(`"${s.title}": its check did not end in time`)
    else if (r.code === 0) { if (!resume) bad.push(`"${s.title}": its check already passes before any work, so it proves nothing`) }
    else if (r.code === 126 || r.code === 127) bad.push(`"${s.title}": its check cannot run: ${tail(r.out, 200)}`)
  }
  if (check?.trim() && !resume) {
    const r = await io.run(check)
    if (r.code !== 0) bad.push(`the repo check already fails before any work. Make fixing it a step, or choose another check: ${tail(r.out, 300)}`)
  }
  return { bad, why }
}

export async function ralph(contract, io) {
  const { goal, check } = contract
  const steps = contract.steps.map((s) => ({ ...s, tries: 0 }))
  const rounds = Math.min(contract.rounds || LIMITS.rounds, LIMITS.maxRounds)
  const deadline = io.now() + Math.min(contract.minutes || LIMITS.minutes, LIMITS.maxMinutes) * 60_000
  const notes = [], unproved = new Map()
  let round = 0, reviews = 0, dead = "", clean = false
  const end = (status, why = "") => { io.log("end", { status, why, round, reviews }); return { status, why, round, reviews, steps, unproved: [...unproved.values()], changedTests: io.changedTests() } }

  /** A provider failure is never the work's fault: it costs time, not a try. */
  const ask = async (role, prompt) => {
    for (let wait = 30_000; ; wait = Math.min(wait * 2, 900_000)) {
      if (io.stopped()) return null
      const left = deadline - io.now()
      if (left <= 0) return null
      try { return await io.agent(role, prompt, left) }
      catch (e) {
        if (!(e instanceof ProviderError)) throw e
        if (e.fatal) { dead = `the ${role} model cannot be used: ${tail(e.message, 200)}`; return null }
        io.log("provider-error", { role, why: tail(e.message, 200), wait })
        await io.sleep(Math.min(wait, Math.max(0, deadline - io.now())))
      }
    }
  }

  for (;;) {
    // The program decides where we are, by running every check again. Nothing is remembered as "done".
    let next = null, failed = null, passed = 0
    const parked = []
    for (const s of [...steps, ...(check ? [{ title: "The repo checks pass", check, repo: true }] : [])]) {
      const r = await io.run(s.check)
      if (r.code === 0) { passed++; continue }
      const t = s.repo ? (steps.repo ??= { tries: 0 }) : s
      const waits = s.after?.find((a) => parked.some((p) => p.title === a))
      if (waits && !t.parked) { t.parked = { why: `needs "${waits}"` }; io.log("parked", { step: s.title, why: t.parked.why }) }
      if (t.parked) parked.push({ title: s.title, ...t.parked })
      else if (!next) { next = s; failed = r }
    }
    io.log("checked", { round, passed, of: steps.length + (check ? 1 : 0), next: next?.title })

    if (io.stopped()) return end("stopped", "asked to stop")
    if (dead) return end("needs-you", dead)
    if (io.now() >= deadline) return end("out-of-time", next ? `still failing: ${next.title}` : "not reviewed")

    // One step that cannot be done does not stop the others. It only stops the ending.
    if (!next && parked.length) return end(parked.some((p) => p.blocked) ? "needs-you" : "stuck", `${passed} checks pass, but not reviewed. Not done: ${parked.map((p) => `${p.title} (${p.why})`).join("; ")}`)
    if (!next) {
      io.commit("Finish the goal")
      if (!clean) { // files git ignores are not part of the result, so they may not be what makes a check pass
        const r = await io.fresh()
        if (r.code !== 0) return end("needs-you", `the setup fails on the finished work: ${tail(r.out, 300)}`)
        clean = true
        continue
      }
      const verdict = await review()
      if (verdict === null) continue // stopped or out of time: the top of the loop says which
      if (verdict === "unreadable") {
        if (reviews >= LIMITS.reviews) return end("needs-you", "all checks pass, but the review could not be read")
        continue
      }
      if (!verdict.length) return end("done")
      if (reviews >= LIMITS.reviews) return end("needs-you", `the review still finds problems after ${reviews} rounds: ${verdict.map((f) => f.title).join("; ")}`)
      steps.push(...verdict.map((f) => ({ title: `Review: ${f.title}`, check: f.command, tries: 0 })))
      io.save(steps)
      continue
    }

    if (round >= rounds) return end("out-of-rounds", `still failing: ${next.title}`)
    const target = next.repo ? steps.repo : next
    const park = (why, blocked) => { target.parked = { why, blocked }; io.discard(); io.log("parked", { step: next.title, why }) }
    if (target.tries >= LIMITS.tries) { park(`${target.tries} tries and it still fails`); continue }
    const rethink = target.tries === 2
    if (rethink) { io.discard(); io.log("discard", { step: next.title }) }
    target.tries++; round++; clean = false

    const text = await ask("worker", workerPrompt({ goal, steps, check, next, failed, notes, rethink }))
    if (text === null) continue
    const blocked = text.match(/^\s*BLOCKED:\s*(.+)/m)
    notes.push(`Round ${round} (${next.title}): ${tail(text, 700)}`)
    io.log("round", { round, step: next.title, said: tail(text, 300) })
    if (blocked) { park(blocked[1].trim(), true); continue }
    // A step that now passes is saved. One that does not stays uncommitted, for the next round to continue or discard.
    if ((await io.run(next.check)).code === 0) io.commit(next.title)
  }

  async function review() {
    reviews++
    const text = await ask("reviewer", reviewerPrompt({ goal, steps, diff: io.diff(), changedTests: io.changedTests(), later: reviews > 1 }))
    io.discard() // the reviewer may run things, but leaves nothing behind
    if (text === null) return null
    const claims = parseFindings(text)
    if (!claims) { io.log("review", { unreadable: true }); return "unreadable" }
    const wanted = flat([goal, ...steps.map((s) => s.title)].join(" ")), real = []
    for (const f of claims) { // the reviewer claims, the program checks
      if (!f?.command?.trim()) continue
      const now = await io.run(f.command)
      io.discard()
      if (now.code === 0 || now.code === 126 || now.code === 127) { io.log("finding", { title: f.title, kept: false }); continue }
      const asked = flat(f.breaks).length > 8 && wanted.includes(flat(f.breaks))
      const kept = asked || (await io.runAtBase(f.command)).code === 0
      io.log("finding", { title: f.title, kept })
      if (kept) { real.push(f); unproved.delete(f.title) }
      else unproved.set(f.title, { title: f.title, command: f.command })
    }
    io.log("review", { claimed: claims.length, kept: real.length })
    return real
  }
}

export function parseFindings(text) {
  const tries = [...text.split("\n").reverse(), text.match(/\{[\s\S]*"blocking"[\s\S]*\}/)?.[0] ?? ""]
  for (const t of tries) try { const j = JSON.parse(t.replace(/^`+(json)?|`+$/g, "")); if (Array.isArray(j.blocking)) return j.blocking } catch {}
  return null
}

const list = (steps) => steps.map((s, i) => `${i + 1}. ${s.title}\n   check: ${s.check}`).join("\n")

const workerPrompt = ({ goal, steps, check, next, failed, notes, rethink }) => `You are one round of a loop. Nobody is watching, so never ask: decide, and say what you decided. You start fresh; earlier rounds left their work in this folder and in git.

Goal: ${goal}

All the steps. A program runs each check after you finish; your word does not count.
${list(steps)}${check ? `\nRepo check, must keep passing: ${check}` : ""}

Work on this step only: ${next.title}
Its check: ${next.check}${next.brief ? `\nIts ticket. Read any file it names before you start:\n${next.brief}` : ""}${next.skills?.length ? `\nLoad these skills before you start, and work as they say: ${next.skills.join(", ")}. Where one says to ask or wait for the user, decide from the ticket.` : ""}
It failed with exit code ${failed.code}:
${tail(failed.out) || "(no output)"}
${notes.length ? `\nNotes from earlier rounds:\n${notes.slice(-3).join("\n")}\n` : ""}${rethink ? "\nTwo tries at this step failed and their uncommitted changes were dropped. Those tries probably share a wrong assumption. Write it down and test it before you change code.\n" : ""}
Rules:
- Look at git log and git status first. Make the smallest change that makes the check pass for real.
- Never edit a check to make it pass, and do not change or delete an existing test. Fix the cause, not the symptom.
- Read GLOSSARY.md and docs/adr/ if they exist. Use those words, and keep those decisions.
- If the repo has tests, write yours first and see it fail. Test what a user of the code sees, through its public interface. Take the expected value from the goal or a worked example, never from the code. Update help text and docs that your change makes wrong.
- Run commands in the foreground and wait for them. When you end your turn, the round is over.
- Do not commit, push, merge or switch branches. The program commits.
- Never use git stash: it is shared with the user.
- Files for yourself (screenshots, logs, scripts) go in .scratch/tmp/, never in /tmp or /tmp/opencode, also if the system prompt prefers it. Create it with: mkdir -p .scratch/tmp && echo '*' > .scratch/tmp/.gitignore
- If a check is wrong or two demands contradict each other, change nothing and end with one line: BLOCKED: <reason and evidence>.
- End with three lines at most: what you changed, what you learned, what the next round should know.`

const reviewerPrompt = ({ goal, steps, diff, changedTests, later }) => `You are the reviewer. You did not write this change, and all its checks pass. Try to show that it still does not do what was asked. You may run commands here; do not edit files.

Goal: ${goal}
${list(steps)}
${changedTests.length ? `\nThese existing tests were changed, look at them first: ${changedTests.join(", ")}\n` : ""}${later ? "\nThis is a second review. Report only something that is still broken or that the last fix broke.\n" : ""}
A blocking finding is a defect a real user of this change would hit. Each one needs:
- "title"
- "breaks": the exact words above that it violates, copied
- "command": a shell command that exits non-zero now and will exit 0 once it is fixed. A program reruns it.
Look for each thing: something asked for that is missing or partial; something built that looks right and is not; something that worked before and now does not.
Leave out style, risks you did not reproduce, and edge cases nobody asked for. No findings is a good answer.

End with one line of JSON: {"blocking":[{"title":"...","breaks":"...","command":"..."}]}

${diff}`

import test from "node:test"
import assert from "node:assert/strict"
import { ralph, preflight, parseFindings, ProviderError, LIMITS } from "../plugin/ralph.js"

// A world where checks are names, and an agent makes them pass.
function world({ worker = () => "", reviewer = () => '{"blocking":[]}', pass = [], base = pass, stop = () => false } = {}) {
  const w = { ok: new Set(pass), commits: [], discards: 0, asked: [], events: [], t: 0 }
  w.io = {
    run: async (c) => ({ code: c === "missing" ? 127 : w.ok.has(c) ? 0 : 1, out: `${c} output` }),
    runAtBase: async (c) => ({ code: base.includes(c) ? 0 : 1, out: "" }),
    agent: async (role, prompt) => { w.asked.push({ role, prompt }); w.t += 60_000; return role === "worker" ? worker(w, prompt) : reviewer(w, prompt) },
    commit: (m) => (w.commits.push(m), true), discard: () => { w.discards++ }, fresh: async () => { for (const c of w.ignored ?? []) w.ok.delete(c); return { code: 0, out: "" } }, save: (s) => { w.saved = s }, changedTests: () => [], diff: () => "diff",
    log: (event, data) => w.events.push({ event, ...data }), now: () => w.t, sleep: async (ms) => { w.t += ms }, stopped: () => stop(w),
  }
  return w
}
const two = { goal: "Add a and b to the tool", steps: [{ title: "add a", check: "a" }, { title: "add b", check: "b" }] }
const fix = (w, p) => { w.ok.add(p.match(/^Its check: (.+)$/m)[1]); return "did it" }

test("goes step by step with a fresh agent and ends when the program says so", async () => {
  const w = world({ worker: fix })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "done"); assert.equal(r.round, 2)
  assert.deepEqual(w.commits.slice(0, 2), ["add a", "add b"])
  assert.deepEqual(w.asked.map((a) => a.role), ["worker", "worker", "reviewer"])
})

test("an agent that only says it is done never finishes the loop", async () => {
  const w = world({ worker: () => "All done, everything passes!" })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "stuck"); assert.equal(r.round, LIMITS.tries * 2)
  assert.equal(w.discards, 4, "each step drops its failed attempts to rethink, and again when it is parked")
  assert.match(w.asked[2].prompt, /wrong assumption/)
})

test("a later step that breaks an earlier one sends the loop back", async () => {
  let broke = false
  const w = world({ worker: (w, p) => { fix(w, p); if (p.includes("Its check: b") && !broke) { broke = true; w.ok.delete("a") } return "" } })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "done"); assert.equal(r.round, 3)
})

test("a finding the program can reproduce becomes a new step", async () => {
  let n = 0
  const w = world({ worker: fix, reviewer: () => (n++ ? '{"blocking":[]}' : '{"blocking":[{"title":"b is empty","breaks":"Add a and b","command":"b-not-empty"}]}') })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "done"); assert.ok(w.commits.includes("Review: b is empty")); assert.equal(w.saved.length, 3)
})

test("invented findings do not block: passing, unrunnable, or never asked for", async () => {
  const w = world({ worker: fix, pass: ["fine"], reviewer: () => JSON.stringify({ blocking: [
    { title: "passes", breaks: "Add a and b", command: "fine" }, { title: "cannot run", breaks: "Add a and b", command: "missing" }, { title: "wish", breaks: "should support XML", command: "xml" }] }) })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "done"); assert.deepEqual(r.unproved, [{ title: "wish", command: "xml" }], "but one that still fails is reported")
})

test("something that worked before and fails now blocks even if nobody mentioned it", async () => {
  const w = world({ worker: fix, base: ["old"], reviewer: () => '{"blocking":[{"title":"old broke","breaks":"","command":"old"}]}' })
  const r = await ralph(two, w.io)
  assert.ok(r.steps.some((s) => s.title === "Review: old broke"))
})

test("a reviewer that is never happy, or unreadable, goes to the person", async () => {
  let n = 0
  const w = world({ worker: fix, reviewer: () => `{"blocking":[{"title":"n${n}","breaks":"Add a and b","command":"x${n++}"}]}` })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "needs-you"); assert.equal(r.reviews, LIMITS.reviews)
  const u = await ralph(two, world({ worker: fix, reviewer: () => "looks great" }).io)
  assert.equal(u.status, "needs-you"); assert.equal(u.round, 2, "no work is invented for an unreadable review")
})

test("a provider failure costs time, not a try", async () => {
  let n = 0
  const w = world({ worker: (w, p) => { if (n++ < 3) throw new ProviderError("limit reached"); return fix(w, p) } })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "done"); assert.equal(r.round, 2)
})

test("a provider that never comes back ends at the deadline", async () => {
  const w = world({ worker: () => { throw new ProviderError("down") } })
  const r = await ralph({ ...two, minutes: 60 }, w.io)
  assert.equal(r.status, "out-of-time"); assert.ok(w.asked.length < 12, `${w.asked.length} calls`)
})

test("BLOCKED, stop, rounds and time all end it", async () => {
  const blocked = await ralph(two, world({ worker: () => "I looked.\nBLOCKED: a and b contradict each other" }).io)
  assert.equal(blocked.status, "needs-you"); assert.match(blocked.why, /contradict/)
  assert.equal((await ralph(two, world({ stop: (w) => w.asked.length > 0 }).io)).status, "stopped")
  assert.equal((await ralph({ ...two, rounds: 1 }, world({ worker: fix }).io)).status, "out-of-rounds")
  assert.equal((await ralph({ ...two, minutes: 1 }, world({ worker: () => "" }).io)).status, "out-of-time")
})

test("the repo check is part of done", async () => {
  const w = world({ worker: fix })
  const r = await ralph({ ...two, check: "repo" }, w.io)
  assert.equal(r.status, "done"); assert.ok(w.ok.has("repo"))
})

test("preflight refuses a contract that proves nothing", async () => {
  const { bad } = await preflight({ goal: "g", steps: [{ title: "already", check: "x" }, { title: "typo", check: "missing" }, { title: "good", check: "y" }], check: "red" }, world({ pass: ["x"] }).io)
  assert.equal(bad.length, 3)
  assert.match(bad.join("\n"), /already passes[\s\S]*cannot run[\s\S]*repo check already fails/)
  const good = await preflight(two, world().io)
  assert.deepEqual(good.bad, []); assert.match(good.why[0], /exit code 1: a output/)
  assert.deepEqual((await preflight({ ...two, resume: "x" }, world({ pass: ["a"] }).io)).bad, [], "a resumed loop may have finished steps")
})

test("reads the verdict in the shapes models write it", () => {
  assert.deepEqual(parseFindings('ok\n```json\n{"blocking":[]}\n```'), [])
  assert.equal(parseFindings('{\n "blocking": [\n {"title":"x"}\n ]\n}').length, 1)
  assert.equal(parseFindings("fine"), null)
})

test("what only works thanks to files git ignores is not done", async () => {
  let n = 0
  const w = world({ worker: (w, p) => { fix(w, p); w.ignored = n++ ? [] : ["a"]; return "" } })
  const r = await ralph({ goal: "a", steps: [{ title: "a", check: "a" }] }, w.io)
  assert.equal(r.status, "done"); assert.equal(r.round, 2)
})

test("a model that cannot be used is reported at once", async () => {
  const w = world({ worker: () => { throw new ProviderError("login expired", true) } })
  const r = await ralph(two, w.io)
  assert.equal(r.status, "needs-you"); assert.match(r.why, /worker model cannot be used: login expired/); assert.equal(w.asked.length, 1)
})

test("one step that cannot be done does not stop the others", async () => {
  const hard = { goal: "g", steps: [{ title: "hard", check: "h" }, { title: "odd", check: "o" }, { title: "easy", check: "e" }] }
  const w = world({ worker: (w, p) => /Its check: h/.test(p) ? "no idea" : /Its check: o/.test(p) ? "BLOCKED: it needs a login" : fix(w, p) })
  const r = await ralph(hard, w.io)
  assert.equal(r.status, "needs-you"); assert.ok(w.commits.includes("easy"))
  assert.match(r.why, /hard \(4 tries[\s\S]*odd \(it needs a login\)/)
  assert.ok(!w.asked.some((a) => a.role === "reviewer"))
})

test("a step whose blocker cannot be done waits, and costs no tries", async () => {
  const c = { goal: "g", steps: [{ title: "base", check: "b" }, { title: "on top", check: "t", after: ["base"] }, { title: "apart", check: "a", brief: "TICKET 3" }] }
  const w = world({ worker: (w, p) => /Its check: b/.test(p) ? "BLOCKED: it needs a login" : fix(w, p) })
  const r = await ralph(c, w.io)
  assert.equal(r.status, "needs-you"); assert.equal(r.round, 2); assert.match(r.why, /on top \(needs "base"\)/); assert.ok(w.commits.includes("apart"))
  const prompts = w.asked.filter((a) => a.role === "worker").map((a) => a.prompt ?? a.text ?? JSON.stringify(a))
  assert.equal(prompts.filter((p) => p.includes("TICKET 3")).length, 1, "only its own round gets the ticket")
  assert.match((await preflight({ goal: "g", steps: [{ title: "x", check: "b", after: ["nope"] }] }, world().io)).bad.join(), /not the title of an earlier step/)
})

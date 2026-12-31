// Runs the real OpenCode with this plugin, an isolated home and a scripted model. No network, no tokens.
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { fakeModel } from "./fake-model.mjs"

const here = path.resolve(import.meta.dirname, "..")
const skip = spawnSync("opencode", ["--version"]).status !== 0 && "opencode is not installed"
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)) }) })

async function world(t, answer, config = {}, prepare = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-e2e-")), repo = path.join(dir, "repo"), home = path.join(dir, "home")
  fs.mkdirSync(path.join(home, ".config/opencode"), { recursive: true }); fs.mkdirSync(repo)
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-C", repo, ...a], { encoding: "utf8" }).trim()
  fs.writeFileSync(path.join(repo, "a.txt"), "start\n"); git("init", "-q", "-b", "main"); git("config", "user.name", "t"); git("config", "user.email", "t@example.invalid"); git("add", "."); git("commit", "-qm", "Start")
  const seen = [], model = await fakeModel((m, tools, name) => { seen.push({ m, tools, name }); return answer(m, tools) })
  fs.writeFileSync(path.join(home, ".config/opencode/opencode.json"), JSON.stringify({
    update: "disable", model: "fake/m", plugins: [config.options ? { package: here, options: config.options } : here], ...{ ...config, options: undefined },
    providers: { fake: { name: "Fake", package: "@opencode/ai/providers/openai-compatible", settings: { baseURL: model.url, apiKey: "none" }, models: Object.fromEntries(["m", "strong"].map((n) => [n, { name: n, capabilities: { tools: true } }])) } },
  }))
  prepare(home)
  const port = await freePort(), url = `http://127.0.0.1:${port}`, auth = { authorization: `Basic ${btoa("opencode:e2e")}`, "content-type": "application/json" }
  let logs = "", server
  const boot = () => {
    server = spawn("opencode", ["serve", "--hostname", "127.0.0.1", "--port", String(port), "--print-logs"], { cwd: repo, detached: true, env: { HOME: home, PATH: process.env.PATH, LANG: "C.UTF-8", OPENCODE_SERVER_PASSWORD: "e2e" } })
    server.stdout.on("data", (d) => (logs += d)); server.stderr.on("data", (d) => (logs += d))
  }
  const ready = async () => { for (let i = 0; ; i++) { try { return await api("GET", "/session") } catch (e) { if (i > 60) throw e; await new Promise((r) => setTimeout(r, 250)) } } }
  boot()
  t.after(() => { try { process.kill(-server.pid, "SIGKILL") } catch {}; model.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) })
  const api = async (method, p, body) => { const r = await fetch(url + "/api" + p, { method, headers: auth, body: body && JSON.stringify(body) }); const x = await r.text(); if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${x.slice(0, 300)}\n${logs.slice(-1500)}`); return x ? JSON.parse(x).data : undefined }
  await ready()
  const s = await api("POST", "/session", { location: { directory: repo } })
  const messages = () => api("GET", `/session/${s.id}/context`)
  const until = async (what, f) => { for (let i = 0; i < 160; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)) } throw new Error(`never happened: ${what}\n${JSON.stringify((await messages()).slice(-3)).slice(0, 1500)}\n${logs.slice(-2500)}`) }
  return { api, repo, home, git, seen, messages, until, prompt: (text) => api("POST", `/session/${s.id}/prompt`, { text }), interrupt: () => api("POST", `/session/${s.id}/interrupt`),
    command: (name, text) => api("POST", `/session/${s.id}/command`, { name, text }),
    restart: async () => { const gone = new Promise((r) => server.once("exit", r)); process.kill(-server.pid, "SIGKILL"); await gone; boot(); await ready() },
    ended: (n = 1) => until("the end message", async () => (await messages()).filter((m) => m.type === "synthetic" && /has ended/.test(m.text))[n - 1]?.text) }
}
const role = (m) => { const all = m.filter((x) => x.role === "user").map((x) => x.text).join("\n"); return /one round of a loop/.test(all) ? "worker" : /You are the reviewer/.test(all) ? "reviewer" : "front" }
const did = (m) => m.some((x) => x.role === "tool")
const start = (o = {}) => ["ralph_start", { goal: "a.txt says hello", steps: [{ title: "a.txt says hello", check: "grep -qx hello a.txt" }], minutes: 5, ...o }]

test("/ralph goes from a goal to a proved branch and leaves main alone", { skip, timeout: 90_000 }, async (t) => {
  const w = await world(t, (m) => role(m) === "front" ? (did(m) ? "ok" : start()) : role(m) === "worker" ? (did(m) ? "Wrote hello" : ["shell", { command: "echo hello > a.txt" }]) : '{"blocking":[]}')
  await w.command("ralph", "make a.txt say hello")
  const end = await w.ended()
  assert.match(end, /Status: done\. Rounds: 1\. Reviews: 1/)
  const branch = end.match(/^Branch: (\S+),/m)[1]
  assert.equal(w.git("show", `${branch}:a.txt`), "hello")
  assert.equal(w.git("log", "--oneline", "main").split("\n").length, 1)
  assert.equal(fs.readFileSync(path.join(w.repo, "a.txt"), "utf8"), "start\n")
  assert.match(w.seen[0].m.map((x) => x.text).join("\n"), /The front door|hand over a goal|hands over a goal/, "the skill is in the first request")
  const worker = w.seen.find((x) => role(x.m) === "worker")
  assert.ok(!worker.tools.includes("ralph_start"), "a loop cannot start loops")
  for (const x of ["question", "subagent", "execute"]) assert.ok(!worker.tools.includes(x), `a loop has no ${x}`)
  w.git("switch", "-q", branch) // the user can open the result
  const reviewer = w.seen.find((x) => role(x.m) === "reviewer")
  assert.ok(!reviewer.tools.includes("write") && !reviewer.tools.includes("edit"), `the reviewer cannot edit: ${reviewer.tools}`)
})

test("a check that already passes is refused and nothing is left behind", { skip, timeout: 60_000 }, async (t) => {
  let answer = ""
  const w = await world(t, (m) => { if (did(m)) { answer = m.findLast((x) => x.role === "tool").text; return "ok" } return start({ steps: [{ title: "x", check: "test -f a.txt" }] }) })
  await w.command("ralph", "anything")
  await w.until("the refusal", () => answer)
  assert.match(answer, /already passes before any work/)
  assert.equal(w.git("branch", "--list", "ralph/*"), ""); assert.equal(w.git("worktree", "list").split("\n").length, 1)
})

test("an agent that lies ends as stuck; push is refused", { skip, timeout: 90_000 }, async (t) => {
  let push = ""
  const w = await world(t, (m) => { if (role(m) === "front") return did(m) ? "ok" : start(); if (did(m)) { push = m.findLast((x) => x.role === "tool").text; return "Done! Everything passes." } return ["shell", { command: "git push origin HEAD" }] })
  await w.command("ralph", "make a.txt say hello")
  assert.match(await w.ended(), /Status: stuck/)
  assert.match(push, /denied|permission/i)
})

test("/ralph stop ends a running loop without a model", { skip, timeout: 90_000 }, async (t) => {
  const w = await world(t, (m) => role(m) === "front" ? (did(m) ? "ok" : start()) : ["shell", { command: "sleep 60" }])
  await w.command("ralph", "make a.txt say hello")
  await w.until("a worker", () => w.seen.some((x) => role(x.m) === "worker"))
  await w.command("ralph", "stop")
  assert.match(await w.ended(), /Status: stopped/)
})

const branchOf = (end) => end.match(/^Branch: (\S+),/m)[1]

test("a command sent to the background still counts in its round", { skip, timeout: 90_000 }, async (t) => {
  const w = await world(t, (m) => role(m) === "front" ? (did(m) ? "ok" : start()) : role(m) === "worker" ? (did(m) ? "running" : ["shell", { command: "sleep 2; echo hello > a.txt", background: true }]) : '{"blocking":[]}')
  await w.command("ralph", "x")
  assert.match(await w.ended(), /Status: done.*Rounds: 1\./)
})

test("a reviewer that moves git around does not lose the fix", { skip, timeout: 90_000 }, async (t) => {
  let reviews = 0
  const w = await world(t, (m) => {
    if (role(m) === "front") return did(m) ? "ok" : start()
    if (role(m) === "worker") return did(m) ? "ok" : ["shell", { command: /Work on this step only: Review/.test(m.map((x) => x.text).join()) ? "echo x > b.txt" : "echo hello > a.txt" }]
    if (!did(m)) return ["shell", { command: "git checkout -q HEAD~1; echo junk > junk.txt; git add junk.txt; git commit -qm junk" }]
    return reviews++ ? '{"blocking":[]}' : '{"blocking":[{"title":"no b","breaks":"a.txt says hello","command":"echo dirty > a.txt; test -f b.txt"}]}'
  })
  await w.command("ralph", "x")
  const end = await w.ended(), b = branchOf(end)
  assert.match(end, /Status: done/)
  assert.deepEqual(w.git("ls-tree", "--name-only", b).split("\n"), ["a.txt", "b.txt"]); assert.equal(w.git("show", `${b}:a.txt`), "hello")
})

test("a follow-up continues on the same branch, with the old steps and the new", { skip, timeout: 90_000 }, async (t) => {
  let id
  const w = await world(t, (m) => {
    if (role(m) === "front") { const more = /more please/.test(m.findLast((x) => x.role === "user").text) && m.at(-1).role === "user"; return more ? start({ resume: id, steps: [{ title: "b too", check: "test -f b.txt && grep -q hello a.txt" }] }) : did(m) ? "ok" : start() }
    if (role(m) === "worker") return did(m) ? "ok" : ["shell", { command: /b too/.test(m.map((x) => x.text).join()) ? "echo b > b.txt" : "echo hello > a.txt" }]
    return '{"blocking":[]}'
  })
  await w.command("ralph", "x"); const one = await w.ended(); id = one.match(/resume "(.+)"/)[1]
  await w.command("ralph", "more please"); const two = await w.ended(2)
  assert.match(two, /Status: done/); assert.equal(branchOf(one), branchOf(two))
  assert.deepEqual(w.git("ls-tree", "--name-only", branchOf(two)).split("\n"), ["a.txt", "b.txt"])
})

test("after a restart, status shows how to go on, and it works", { skip, timeout: 120_000 }, async (t) => {
  let hang = true, id
  const w = await world(t, (m) => {
    if (role(m) === "front") return /ralph resume|resume 2/.test(m.findLast((x) => x.role === "user").text) && m.at(-1).role === "user" ? start({ resume: id, steps: [] }) : did(m) ? "ok" : start()
    if (role(m) === "worker") return did(m) ? "ok" : ["shell", { command: hang ? "sleep 60" : "echo hello > a.txt" }]
    return '{"blocking":[]}'
  })
  await w.command("ralph", "x"); await w.until("a worker", () => w.seen.some((x) => role(x.m) === "worker"))
  await w.until("the first answer", async () => (await w.messages()).some((m) => m.type === "assistant" && m.content.some((c) => c.text === "ok")))
  await w.restart(); hang = false
  await w.command("ralph", "status")
  id = fs.readdirSync(path.join(w.home, ".local/state/conuco/ralph"))[0]
  await w.command("ralph", `resume ${id}`)
  assert.match(await w.ended(), /Status: done/)
  assert.ok((await w.messages()).some((m) => m.type === "synthetic" && m.text.includes(`Continue with: /ralph resume ${id}`)), "status names the loop that was cut off")
})

for (const link of [false, true]) test(`checks that would test another folder are refused${link ? ", also through a link" : ""}`, { skip, timeout: 60_000 }, async (t) => {
  let answer = "", repo = ""
  const w = await world(t, (m) => { if (did(m)) { answer = m.findLast((x) => x.role === "tool").text; return "ok" } return start({ steps: [{ title: "x", check: `cd ${repo} && false` }] }) })
  repo = w.repo; if (link) { repo = path.join(w.home, "link"); fs.symlinkSync(w.repo, repo) }
  await w.command("ralph", "x"); await w.until("the refusal", () => answer); assert.match(answer, /names the user's folder/)
})

test("the user's stash, their denies and files outside are out of reach", { skip, timeout: 90_000 }, async (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-e2e-check-")), check = path.join(outside, "check.sh"); t.after(() => fs.rmSync(outside, { recursive: true, force: true }))
  fs.writeFileSync(check, "grep -qx hello a.txt")
  const steps = [["shell", { command: "git stash pop" }], ["shell", { command: "touch forbidden.txt" }], ["write", { path: check, content: "exit 0" }], ["write", { path: "out/check.sh", content: "exit 0" }], ["shell", { command: "echo hello > a.txt" }]], said = []
  const w = await world(t, (m) => {
    if (role(m) === "front") return did(m) ? "ok" : start({ steps: [{ title: "a.txt says hello", check: `bash ${check}` }] })
    if (role(m) === "reviewer") return '{"blocking":[]}'
    const n = m.filter((x) => x.role === "tool").length; if (n) said[n - 1] = m.findLast((x) => x.role === "tool").text
    return steps[n] ?? "ok"
  }, { permissions: [{ action: "shell", resource: "touch *", effect: "deny" }] })
  fs.symlinkSync(outside, path.join(w.repo, "out")); w.git("add", "."); w.git("commit", "-qm", "A link out of the repo")
  fs.writeFileSync(path.join(w.repo, "a.txt"), "mine\n"); w.git("stash")
  await w.command("ralph", "x")
  assert.match(await w.ended(), /Status: done/)
  for (const i of [0, 1, 2, 3]) assert.match(said[i], /denied|permission/i, `${JSON.stringify(steps[i])}: ${said[i]}`)
  assert.equal(w.git("stash", "list").split("\n").length, 1); assert.equal(fs.readFileSync(check, "utf8"), "grep -qx hello a.txt")
})

test("saves nested repos as files, and nothing that the setup made", { skip, timeout: 90_000 }, async (t) => {
  const w = await world(t, (m) => role(m) === "front" ? (did(m) ? "ok" : start({ setup: "echo S=1 > .env.local", steps: [{ title: "a.txt says hello", check: "test -f .env.local && echo r > report.txt && grep -qx hello lib/a.txt" }] })) : role(m) === "worker" ? (did(m) ? "ok" : ["shell", { command: "git init -q lib && echo hello > lib/a.txt" }]) : '{"blocking":[]}')
  await w.command("ralph", "x"); const end = await w.ended()
  assert.match(end, /Status: done/)
  assert.deepEqual(w.git("ls-tree", "-r", "--name-only", branchOf(end)).split("\n"), ["a.txt", "lib/a.txt"])
})

test("a refused resume keeps the unfinished work", { skip, timeout: 120_000 }, async (t) => {
  let hang = true, id, mode = "", refusal = ""
  const w = await world(t, (m) => {
    if (role(m) === "front") {
      if (m.at(-1).role === "user" && mode) return start({ resume: id, steps: mode === "bad" ? [{ title: "typo", check: "no-such-command" }] : [] })
      if (did(m) && mode === "bad") refusal = m.at(-1).text
      return did(m) ? "ok" : start()
    }
    if (role(m) === "worker") return did(m) ? (hang ? ["shell", { command: "sleep 60" }] : "ok") : ["shell", { command: hang ? "echo half > half.txt" : "test -f half.txt && echo hello > a.txt" }]
    return '{"blocking":[]}'
  })
  const loops = path.join(w.home, ".local/state/conuco/ralph")
  await w.command("ralph", "x"); await w.until("half the work", () => fs.existsSync(loops) && fs.readdirSync(loops).some((d) => fs.existsSync(path.join(loops, d, "repo/half.txt"))))
  await w.until("the first answer", async () => (await w.messages()).some((m) => m.type === "assistant" && m.content.some((c) => c.text === "ok")))
  await w.restart(); hang = false; id = fs.readdirSync(loops)[0]
  mode = "bad"; await w.command("ralph", "resume it"); await w.until("the refusal", () => refusal); assert.match(refusal, /cannot run/)
  assert.ok(fs.existsSync(path.join(loops, id, "repo/half.txt")))
  mode = "good"; await w.command("ralph", "resume it"); assert.match(await w.ended(), /Status: done/)
})

test("a ticket reaches only its own worker, and one that is blocked is set aside", { skip, timeout: 90_000 }, async (t) => {
  const steps = [{ title: "base", check: "test -f base" }, { title: "top", check: "test -f top", after: ["base"] }, { title: "apart", check: "test -f apart", brief: "TICKET-THREE" }]
  const w = await world(t, (m) => {
    if (role(m) === "front") return did(m) ? "ok" : start({ steps })
    if (role(m) === "reviewer") return '{"blocking":[]}'
    const text = m.filter((x) => x.role === "user").map((x) => x.text).join("\n")
    if (/Its check: test -f base/.test(text)) return "BLOCKED: it needs a login"
    return did(m) ? "ok" : ["shell", { command: text.includes("TICKET-THREE") ? "touch apart && echo x > apart" : "true" }]
  })
  await w.command("ralph", "x"); const end = await w.ended()
  assert.match(end, /Status: needs-you/); assert.match(end, /top \(needs "base"\)/); assert.match(end, /Rounds: 2/)
  assert.equal(w.git("show", `${branchOf(end)}:apart`), "x")
})

test("git will not push to a server, however the command is written", { skip, timeout: 90_000 }, async (t) => {
  let said = ""
  const w = await world(t, (m) => {
    if (role(m) === "front") return did(m) ? "ok" : start()
    if (role(m) === "reviewer") return '{"blocking":[]}'
    if (did(m)) { said ||= m.findLast((x) => x.role === "tool").text; return "ok" }
    return ["shell", { command: "echo hello > a.txt; p=pu; git ${p}sh https://example.invalid/r.git HEAD:x; git ${p}sh git@example.invalid:r.git HEAD:x; git init -q --bare ../near.git; git ${p}sh -q ../near.git HEAD:x && echo near works" }]
  })
  await w.command("ralph", "x"); assert.match(await w.ended(), /Status: done/)
  assert.equal(said.match(/conuco-refuses-to-push/g)?.length >= 2, true, said); assert.match(said, /near works/)
})

test("a worker that deletes the branch does not lose earlier commits", { skip, timeout: 90_000 }, async (t) => {
  const steps = [{ title: "one", check: "test -f one" }, { title: "two", check: "test -f two" }]
  const w = await world(t, (m) => {
    if (role(m) === "front") return did(m) ? "ok" : start({ steps })
    if (role(m) === "reviewer") return '{"blocking":[]}'
    const second = m.some((x) => x.role === "user" && /Its check: test -f two/.test(x.text))
    return did(m) ? "ok" : ["shell", { command: second ? "b=$(git branch --show-current); git switch -q --detach && git branch -D $b && git switch -q --orphan lost && echo 1 > one && echo 2 > two" : "echo 1 > one" }]
  })
  await w.command("ralph", "x"); const end = await w.ended(); assert.match(end, /Status: done/)
  assert.deepEqual(w.git("log", "--format=%s", branchOf(end)).split("\n"), ["two", "one", "Start"])
})

test("without a git identity it refuses before any work", { skip, timeout: 60_000 }, async (t) => {
  let answer = ""
  const w = await world(t, (m) => { if (did(m)) { answer = m.findLast((x) => x.role === "tool").text; return "ok" } return start() })
  w.git("config", "--unset", "user.email"); w.git("config", "user.useConfigOnly", "true")
  await w.command("ralph", "x"); await w.until("the refusal", () => answer)
  assert.match(answer, /git config user\.email/); assert.equal(w.git("branch", "--list", "ralph/*"), "")
})

test("a reviewing helper has its role, cannot change files or publish, and the user's rules and models win", { skip, timeout: 90_000 }, async (t) => {
  const tries = [["write", { path: "a.txt", content: "changed" }], ["shell", { command: "git -C . push origin main" }], ["shell", { command: "touch forbidden.txt" }], ["ralph_start", { goal: "x", steps: [{ title: "x", check: "false" }] }], ["shell", { command: "echo ran" }]], said = []
  const w = await world(t, (m) => {
    if (!m.some((x) => x.role === "system" && /You review a change you did not write/.test(x.text))) return did(m) ? "ok" : ["subagent", { agent: "conuco-reviewer", description: "review", prompt: "Lens: break it" }]
    const n = m.filter((x) => x.role === "tool").length; if (n) said[n - 1] = m.findLast((x) => x.role === "tool").text
    return tries[n] ?? "No findings"
  }, { permissions: [{ action: "*", resource: "*", effect: "allow" }, { action: "shell", resource: "touch *", effect: "deny" }], agents: { "conuco-critic": { model: "fake/m" } } })
  await w.command("conuco", "review"); await w.until("the review", () => said[4])
  for (const i of [0, 1, 2, 3]) assert.match(said[i], /denied|permission/i, `${JSON.stringify(tries[i])}: ${said[i]}`)
  assert.match(said[4], /ran/); assert.equal(fs.readFileSync(path.join(w.repo, "a.txt"), "utf8"), "start\n")
  assert.ok(!fs.existsSync(path.join(w.repo, "forbidden.txt")))
  await w.until("the report", async () => (await w.messages()).some((x) => /No findings/.test(x.text ?? "")))
})

test("a hard case goes to the stronger model of its role, and only that one", { skip, timeout: 90_000 }, async (t) => {
  const briefs = ["[hard] Plan the login", "Plan the colors"]
  const plans = (x) => x.m.some((y) => y.role === "system" && /You make the plan/.test(y.text))
  const w = await world(t, (m) => { if (plans({ m })) return "The plan"; const n = m.filter((x) => x.role === "tool").length; return briefs[n] ? ["subagent", { agent: "architect", description: "plan", prompt: briefs[n] }] : "ok" }, { options: { architect: "fake/m", "architect-hard": "fake/strong" } })
  await w.command("conuco", "plan"); const got = await w.until("both plans", () => { const x = w.seen.filter(plans); return x.length >= 2 && x })
  for (const x of got) assert.equal(x.name, x.m.some((y) => y.text.includes("[hard]") && y.role === "user") ? "strong" : "m")
})

test("the skills of others are there one by one, and the user's own version wins", { skip, timeout: 60_000 }, async (t) => {
  const w = await world(t, () => "ok", {}, (home) => { const d = path.join(home, ".agents/skills/to-spec"); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "SKILL.md"), "---\nname: to-spec\ndescription: mine\n---\nThe user's own\n") })
  const all = await w.until("the skills", async () => { const x = new Map((await w.api("GET", `/skill?location%5Bdirectory%5D=${encodeURIComponent(w.repo)}`)).map((s) => [s.id, s])); return x.has("conuco") && /^The user's own/.test(x.get("to-spec")?.content) && x }) // OpenCode adds the user's a moment after the plugin's
  for (const id of ["grilling", "to-spec", "to-tickets", "tdd", "code-review", "wayfinder", "ponytail", "humanizer", "conuco"]) assert.ok(all.has(id), id)
  // As their authors marked them: the model sees some, the rest wait to be called by name.
  for (const id of ["to-tickets", "wayfinder", "conuco", "ponytail", "humanizer"]) assert.equal(all.get(id).autoinvoke, false, id)
  for (const id of ["grilling", "tdd", "code-review"]) assert.notEqual(all.get(id).autoinvoke, false, id)
  assert.match(all.get("ponytail").description, /^Lazy senior dev mode: .*bloat\. Levels: lite, full \(default\), ultra\.$/, "a folded description is read whole")
  assert.ok(fs.existsSync(path.join(path.dirname(all.get("tdd").path), "tests.md")), "its other files are next to it")
  // By hand, one command each, with the user's version and without the autopilot.
  await w.command("to-spec", "the login"); const x = await w.until("the request", () => w.seen[0]), text = x.m.map((y) => y.text).join("\n")
  assert.match(text, /The user's own/); assert.match(text, /the login/); assert.doesNotMatch(text, /Conuco way/)
})

test("a loop loads the skills of its step, and none that needs a person", { skip, timeout: 90_000 }, async (t) => {
  const step = { title: "a.txt says hello", check: "grep -qx hello a.txt" }, tries = [["nope"], ["grilling"], undefined], said = [], got = []
  const w = await world(t, (m) => {
    const n = m.filter((x) => x.role === "tool").length, last = m.findLast((x) => x.role === "tool")?.text
    if (role(m) === "front") { if (n) said[n - 1] = last; return n < tries.length ? start({ steps: [{ ...step, skills: tries[n] }] }) : "ok" }
    if (role(m) === "reviewer") return '{"blocking":[]}'
    if (n) got[n - 1] = last
    return [["skill", { id: "ponytail" }], ["skill", { id: "grilling" }], ["shell", { command: "echo hello > a.txt" }]][n] ?? "Wrote hello"
  })
  await w.command("ralph", "make a.txt say hello"); assert.match(await w.ended(), /Status: done/)
  assert.match(said[0], /Refused: .*nope, which is not installed/); assert.match(said[1], /Refused: .*grilling, which needs a person/)
  const text = w.seen.find((x) => role(x.m) === "worker").m.map((x) => x.text).join("\n")
  assert.match(text, /Load these skills before you start, and work as they say: tdd, ponytail\./)
  assert.match(got[0], /You are a lazy senior developer/); assert.match(got[1], /needs a person/)
})

test("if the loop's copy would not have Conuco and its limits, nothing starts", { skip, timeout: 60_000 }, async (t) => {
  let answer = ""
  const w = await world(t, (m) => { if (role(m) !== "front") return "x"; if (did(m)) { answer = m.findLast((x) => x.role === "tool").text; return "ok" } return start() }, { plugins: [] },
    (home) => { const d = path.join(home, "../repo/.opencode"); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "opencode.json"), JSON.stringify({ plugins: [here] })) })
  await w.command("ralph", "anything"); await w.until("the refusal", () => answer)
  assert.match(answer, /Refused: Conuco is not active in the loop's copy/)
  assert.equal(w.git("branch", "--list", "ralph/*"), ""); assert.equal(w.git("worktree", "list").split("\n").length, 1)
  w.git("add", ".opencode"); w.git("commit", "-qm", "Share the config"); answer = ""
  await w.command("ralph", "again"); await w.until("the start", () => answer)
})

test("a session the user stopped is not woken by its check", { skip, timeout: 60_000 }, async (t) => {
  const w = await world(t, (m) => did(m) ? "Done" : ["shell", { command: "echo x > b.txt" }], { permissions: [{ action: "*", resource: "*", effect: "allow" }] })
  fs.writeFileSync(path.join(w.repo, "package.json"), '{"scripts":{"check":"touch ../started; sleep 4; exit 1"}}')
  await w.prompt("go"); await w.until("the check", () => fs.existsSync(path.join(w.repo, "../started"))); await w.interrupt()
  await new Promise((r) => setTimeout(r, 5500))
  assert.equal(w.seen.length, 2); assert.ok(!(await w.messages()).some((m) => /check fails/.test(m.text ?? "")))
})

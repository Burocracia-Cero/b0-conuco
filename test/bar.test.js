// The Quality Bar at the end of a turn: first the shared rule, then the real Hosts with a scripted model.
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fakeClaude, fakeModel } from "./fake-model.mjs"

process.env.XDG_STATE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-state-"))
const { begin, publish, stop, findCheck, snapshot, LIMIT } = await import("../plugin/bar.js")
test.after(() => fs.rmSync(process.env.XDG_STATE_HOME, { recursive: true, force: true }))

let n = 0
function repo(t, files = { "package.json": JSON.stringify({ scripts: { check: "grep -q good a.txt" } }) }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "conuco-bar-test-"))), id = `s${n++}`
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-C", dir, ...a], { encoding: "utf8" }).trim()
  const write = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text) }
  git("init", "-q", "-b", "main"); write("a.txt", "good\n"); for (const [f, x] of Object.entries(files)) write(f, x)
  git("add", "."); git("commit", "-qm", "Start"); begin(id, dir)
  return { dir, id, git, write, end: (last, hold, ms) => stop(id, last, hold, ms) }
}

test("a question costs nothing, and good work ends in silence", async (t) => {
  const r = repo(t, { "package.json": JSON.stringify({ scripts: { check: "echo ran >> ../ran-$(basename $PWD); grep -q good a.txt" } }) }), ran = path.join(path.dirname(r.dir), `ran-${path.basename(r.dir)}`)
  t.after(() => fs.rmSync(ran, { force: true }))
  assert.equal(await r.end("It is a file."), undefined); assert.ok(!fs.existsSync(ran), "no check without a change")
  r.write("b.txt", "new"); assert.equal(await r.end("Done"), undefined); assert.equal(await r.end("Bye"), undefined)
  assert.equal(fs.readFileSync(ran, "utf8"), "ran\n", "once for each change")
})

test("bad work goes back with the output, and passes when it is fixed", async (t) => {
  const r = repo(t); r.write("a.txt", "bad")
  assert.match((await r.end("Done!")).back, /check fails[\s\S]*npm run check[\s\S]*Not proved:/)
  r.write("a.txt", "good"); assert.equal(await r.end("Fixed"), undefined)
})

test("it cannot go on for ever", async (t) => {
  const same = repo(t); same.write("a.txt", "bad")
  assert.ok((await same.end("Done")).back); assert.match((await same.end("Done")).say, /^Not proved/); assert.equal(await same.end("Done"), undefined)
  const busy = repo(t); let backs = 0
  for (let i = 0; i <= LIMIT.returns; i++) { busy.write("a.txt", `bad ${i}`); if ((await busy.end("Done"))?.back) backs++ }
  assert.equal(backs, LIMIT.returns); assert.equal(await busy.end("Done"), undefined)
})

test("work outside git's view can fix it: the check runs again before giving up", async (t) => {
  const r = repo(t, { ".gitignore": "deps\n", "package.json": JSON.stringify({ scripts: { check: "test -d deps" } }) }); r.write("b.txt", "x")
  assert.ok((await r.end("Done")).back); fs.mkdirSync(path.join(r.dir, "deps")); assert.equal(await r.end("Installed"), undefined)
})

test("an agent that says what is not proved may end", async (t) => {
  for (const line of ["Not proved: it failed before my change", "**Not proved:** waiting for your answer", "- Not proved: x"]) { const r = repo(t); r.write("a.txt", "bad"); assert.equal(await r.end(`Text.\n\n${line}`), undefined, line) }
  const r = repo(t); r.write("a.txt", "bad"); assert.ok((await r.end("This is not proved yet, but done")).back)
})

test("a check that the session changed is not run", async (t) => {
  const r = repo(t), ran = path.join(r.dir, "ran"); r.write("package.json", JSON.stringify({ scripts: { check: "touch ran" } }))
  assert.match((await r.end("Done")).say, /was changed in this session/); assert.ok(!fs.existsSync(ran))
})

test("a repo without a check says so once, and is not a failure", async (t) => {
  const r = repo(t, {}); r.write("a.txt", "bad")
  const first = await r.end("Done"); assert.match(first.say, /has no `check`/); assert.ok(first.mild)
  r.write("a.txt", "worse"); assert.equal(await r.end("Done"), undefined)
})

test("a check that never ends counts as not proved", async (t) => {
  const r = repo(t, { "package.json": JSON.stringify({ scripts: { check: "sleep 30" } }) }); r.write("b.txt", "x")
  assert.match((await r.end("Done", {}, 300)).say, /did not finish in 0.3 s/)
})

test("a committed change counts, and the user's index stays as it was", async (t) => {
  const r = repo(t); r.write("a.txt", "bad"); r.git("commit", "-qam", "Bad"); assert.ok((await r.end("Done")).back)
  r.write("new.txt", "x"); const before = r.git("status", "--porcelain"); snapshot(r.dir); assert.equal(r.git("status", "--porcelain"), before); assert.equal(before, "?? new.txt")
})

test("the check is found in the task file the repo already has", (t) => {
  const has = (files) => findCheck(repo(t, files).dir)?.command
  assert.equal(has({ "mise.toml": '[tools]\nnode = "22"\n\n[tasks.check]\nrun = "x"\n' }), "mise run check")
  assert.equal(has({ "mise.toml": '[tasks]\nbuild = "y"\ncheck = "x"\n' }), "mise run check")
  assert.equal(has({ "mise.toml": '[tasks]\nbuild = "y"\n\n[env]\ncheck = "x"\n' }), undefined)
  assert.equal(has({ justfile: "check: lint\n  x\n" }), "just check"); assert.equal(has({ justfile: 'check := "x"\n' }), undefined)
  assert.equal(has({ Makefile: "check: lint\n\tx\n", "package.json": '{"scripts":{"check":"x"}}' }), "make check")
  assert.equal(has({ "package.json": '{"scripts":{"check":"x"}}', "pnpm-lock.yaml": "" }), "pnpm run check")
  assert.equal(has({ "package.json": '{"scripts":{"test":"x"}}' }), undefined); assert.equal(has({ "package.json": "broken" }), undefined)
})

test("what reaches main is asked for its proof once for each branch, unless only text changed", (t) => {
  const r = repo(t), ask = (c) => !!publish(r.id, c, r.dir), branch = (b, f) => { r.git("switch", "-qc", b, "main"); r.write(f, b); r.git("add", "."); r.git("commit", "-qm", b) }
  branch("docs", "docs/x.md"); assert.ok(!ask("gh pr create --fill"))
  branch("rules", "AGENTS.md"); assert.ok(ask("gh pr create --fill"), "rules for agents are not just text")
  branch("work", "b.js"); for (const c of ["git push -u origin work", "gh pr create --draft", "git status", "gh pr view", "echo push main"]) assert.ok(!ask(c), c)
  assert.ok(ask("npm test && gh pr create --title x")); assert.ok(!ask("gh pr create --title x"), "once")
  branch("other", "c.js"); assert.ok(ask("git push origin HEAD:main")); r.git("switch", "-q", "main"); assert.ok(ask("git push"))
})

// Each Host: one unattended turn in an empty home. `lines` is what a person would see.
const here = path.resolve(import.meta.dirname, ".."), missing = (x) => spawnSync(x, ["--version"]).status !== 0 && `${x} is not installed`
const hosts = {
  "Claude Code": { skip: missing("claude"), shell: "Bash", make: fakeClaude, start: (home, url) => ["claude", ["-p", "go", "--plugin-dir", here, "--dangerously-skip-permissions", "--output-format", "stream-json", "--verbose"], { ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", IS_SANDBOX: "1" }] },
  OpenCode: { skip: missing("opencode"), shell: "shell", make: fakeModel, start: (home, url) => {
    fs.mkdirSync(path.join(home, ".config/opencode"), { recursive: true })
    fs.writeFileSync(path.join(home, ".config/opencode/opencode.json"), JSON.stringify({ update: "disable", model: "fake/m", plugins: [here], permissions: [{ action: "*", resource: "*", effect: "allow" }], providers: { fake: { name: "Fake", package: "@opencode/ai/providers/openai-compatible", settings: { baseURL: url, apiKey: "none" }, models: { m: { name: "m", capabilities: { tools: true } } } } } }))
    return ["opencode", ["run", "--standalone", "go"], {}]
  } },
}
async function turn(t, host, files, answer) {
  const r = repo(t, files), h = hosts[host], home = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-home-")), seen = []
  const model = await h.make((m) => { seen.push(m); const a = answer(seen.length, m); return a.sh ? [h.shell, { command: a.sh, description: "x" }] : a }), [cmd, args, env] = h.start(home, model.url)
  t.after(() => { model.close(); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }) })
  const p = spawn(cmd, args, { cwd: r.dir, env: { HOME: home, PATH: process.env.PATH, LANG: "C.UTF-8", ...env }, stdio: ["ignore", "pipe", "pipe"] })
  let lines = ""; p.stdout.on("data", (d) => (lines += d)); p.stderr.on("data", (d) => (lines += d))
  const code = await new Promise((ok) => p.on("exit", ok))
  return { ...r, seen, lines, code }
}
for (const [host, { skip }] of Object.entries(hosts)) {
  test(`${host}: a question is one request`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, () => "An answer"); assert.equal(r.seen.length, 1, r.lines); assert.doesNotMatch(r.lines, /Not proved|Conuco:/); assert.equal(r.code, 0)
  })
  test(`${host}: bad work goes back, and the fix ends in silence`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, (i) => [{ sh: "echo bad > a.txt" }, "Done!", { sh: "echo good > a.txt" }, "Fixed"][i - 1] ?? "extra")
    assert.equal(r.seen.length, 4, r.lines); assert.match(r.seen[2].at(-1).text, /the repo's check fails/); assert.doesNotMatch(r.lines, /still fails/); assert.equal(r.code, 0)
  })
  test(`${host}: an agent that insists does not get the last word`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, (i) => [{ sh: "echo bad > a.txt" }][i - 1] ?? "Done!")
    assert.equal(r.seen.length, 3, r.lines); assert.match(r.lines, /Not proved: `npm run check` still fails/)
  })
  test(`${host}: a push to main waits for the proof, once`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, (i) => [{ sh: "echo x > b.js; git add .; git -c user.name=t -c user.email=t@example.invalid commit -qm x" }, { sh: "git push --dry-run . main" }, { sh: "git push --dry-run . main" }][i - 1] ?? "Done")
    assert.match(r.seen[2].at(-1).text, /prove the change/); assert.match(r.seen[3].at(-1).text, /up-to-date|Everything/i); assert.equal(r.seen.length, 4)
  })
  test(`${host}: good work, and a repo without a check, end at once`, { skip, timeout: 60_000 }, async (t) => {
    const good = await turn(t, host, undefined, (i) => [{ sh: "echo new > b.txt" }][i - 1] ?? "Done"); assert.equal(good.seen.length, 2, good.lines); assert.doesNotMatch(good.lines, /Not proved/); assert.equal(good.code, 0)
    const none = await turn(t, host, {}, (i) => [{ sh: "echo new > b.txt" }][i - 1] ?? "Done"); assert.equal(none.seen.length, 2, none.lines); assert.equal(none.code, 0)
  })
}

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

test("an agent may end by saying what is not proved, once it has seen the failure, and only if it says something", async (t) => {
  for (const [line, ends] of [["Not proved: it failed before my change", true], ["**Not proved:** waiting for your answer", true], ["- Not proved: x", true], ["Not proved: nothing", false], ["**Not proved:** none", false], ["This is not proved yet, but done", false]]) {
    const r = repo(t); r.write("a.txt", "bad"); assert.ok((await r.end(line)).back, "first it sees the failure")
    r.write("b.txt", "more"); assert.equal(await r.end(`Text.\n\n${line}`) === undefined, ends, line)
  }
})

test("what the user changes between turns is not the agent's, but a turn that was cut off still owes its proof", async (t) => {
  const r = repo(t); await r.end("Hi"); r.write("a.txt", "bad, by the user"); begin(r.id, r.dir); assert.equal(await r.end("It is a file"), undefined)
  const cut = repo(t); cut.write("a.txt", "bad"); assert.equal(await cut.end("Done", { stopped: true }), undefined); begin(cut.id, cut.dir); assert.ok((await cut.end("It is a file")).back)
})

test("a check that the session changed is not run until the user has seen it", async (t) => {
  const r = repo(t), ran = path.join(r.dir, "ran"); r.write("package.json", JSON.stringify({ scripts: { check: "touch ran" } }))
  assert.match((await r.end("Done")).say, /changed in this session/); assert.ok(!fs.existsSync(ran))
  begin(r.id, r.dir); r.write("b.txt", "x"); assert.equal(await r.end("Done"), undefined); assert.ok(fs.existsSync(ran))
  const print = (scripts) => findCheck(repo(t, { "package.json": JSON.stringify({ scripts }) }).dir).print, base = { check: "npm run lint && npm test", lint: "x", test: "y" }
  assert.equal(print({ ...base, dev: "vite" }), print(base)); assert.notEqual(print({ ...base, test: "true" }), print(base)); assert.notEqual(print({ ...base, prelint: "z" }), print(base))
})

test("looking at the files leaves no trace in the repo, whatever is in it", async (t) => {
  const r = repo(t), objects = () => r.git("count-objects", "-v"), before = objects()
  r.write("secret.txt", "x"); fs.chmodSync(path.join(r.dir, "secret.txt"), 0); r.write("big.bin", "x".repeat(6e6)); fs.symlinkSync("nowhere", path.join(r.dir, "link"))
  fs.mkdirSync(path.join(r.dir, "sub")); execFileSync("git", ["init", "-q", path.join(r.dir, "sub")]); const status = r.git("status", "--porcelain")
  r.write(".git/hooks/post-index-change", "#!/bin/sh\ntouch hooked\n"); fs.chmodSync(path.join(r.dir, ".git/hooks/post-index-change"), 0o755) // after `git status`, which runs it too
  assert.equal(await r.end("Done"), undefined); assert.equal(objects(), before); assert.ok(!fs.existsSync(path.join(r.dir, "hooked"))); assert.equal(r.git("status", "--porcelain"), status)
  const at = snapshot(r.dir); r.write("sub/x", "1"); assert.notEqual(snapshot(r.dir), at, "a repo inside this one")
  r.git("reset", "-q"); const one = snapshot(r.dir); r.git("add", "a.txt", "link"); r.git("commit", "-qm", "x"); assert.equal(snapshot(r.dir), one, "a commit is not a change")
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
  assert.equal(has({ justfile: "check target='all':\n  x\n" }), "just check"); assert.equal(has({ justfile: "check-format:\n  x\n" }), undefined); assert.equal(has({ Makefile: "lint check:\n\tx\n" }), "make check"); assert.equal(has({ "mise.toml": '[tasks] # all\ncheck.run = "x"\n' }), "mise run check")
  assert.equal(has({ Makefile: "check: lint\n\tx\n", "package.json": '{"scripts":{"check":"x"}}' }), "make check")
  assert.equal(has({ "package.json": '{"scripts":{"check":"x"}}', "pnpm-lock.yaml": "" }), "pnpm run check")
  assert.equal(has({ "package.json": '{"scripts":{"test":"x"}}' }), undefined); assert.equal(has({ "package.json": "broken" }), undefined)
})

test("what reaches main is asked for its proof once for each branch, unless only text changed", (t) => {
  const on = (branch, files) => { const r = repo(t); if (branch !== "main") r.git("switch", "-qc", branch); for (const f of files) r.write(f, "x"); if (branch !== "main") { r.git("add", "."); r.git("commit", "-qm", "x") } return (c) => !!publish(r.id, c, r.dir) }
  for (const c of ["npm test && gh pr create --title x", "gh pr new --fill", "gh -R o/r pr create", "gh pr create --body 'adds the -d flag'", "gh pr merge -d", "gh pr merge 12 --squash", "gh pr ready", "git push origin HEAD:main", "git push origin +main", 'git push origin "main"', "git -c a=b push origin work:refs/heads/main", "git switch main && git merge work && git push"]) assert.ok(on("work", ["b.js"])(c), c)
  for (const c of ["git push -u origin work", "gh pr create --draft", "gh pr create -d --fill", "gh pr create --base develop", "gh pr ready --undo", "git status", "gh pr view", "echo git push origin main", "git push origin work # main", "git fetch origin main && git push -u origin work", "git commit -m 'Fix main loop' && git push", "git push origin --delete main-old"]) assert.ok(!on("work", ["b.js"])(c), c)
  for (const c of ["git add . && git commit -m x && git push", "git push"]) assert.ok(on("main", ["b.js"])(c), c)
  for (const c of ["git stash push -m x", "git log --grep push", "git commit -m 'Add push'"]) assert.ok(!on("main", ["b.js"])(c), c)
  for (const f of ["docs/guía.md", "README.md", "logo.png"]) assert.ok(!on("work", [f])("gh pr create"), f)
  for (const f of ["AGENTS.md", "requirements.txt", "CMakeLists.txt", "src/docs/handler.js", "README.js"]) assert.ok(on("work", [f])("gh pr create"), f)
  const ask = on("work", ["b.js"]); assert.ok(!ask("git push")); assert.ok(ask("gh pr create")); assert.ok(!ask("gh pr create"), "once")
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
async function turn(t, host, files, answer, prepare = () => {}) {
  const r = repo(t, files); prepare(r); const h = hosts[host], home = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-home-")), seen = []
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
  test(`${host}: a repo that git cannot add whole still gets its answer`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, () => "An answer", (r) => execFileSync("git", ["init", "-q", path.join(r.dir, "empty")])); assert.equal(r.seen.length, 1, r.lines); assert.equal(r.code, 0)
  })
  test(`${host}: a push to main waits for the proof, once`, { skip, timeout: 60_000 }, async (t) => {
    const r = await turn(t, host, undefined, (i) => [{ sh: "echo x > b.js; git add ." }, { sh: "git -c user.name=t -c user.email=t@example.invalid commit -qm x && git push --dry-run . main" }, { sh: "git -c user.name=t -c user.email=t@example.invalid commit -qm x && git push --dry-run . main" }][i - 1] ?? "Done")
    assert.match(r.seen[2].at(-1).text, /prove the change/); assert.match(r.seen[3].at(-1).text, /up-to-date|Everything/i); assert.equal(r.seen.length, 4)
  })
  test(`${host}: good work, and a repo without a check, end at once`, { skip, timeout: 60_000 }, async (t) => {
    const good = await turn(t, host, undefined, (i) => [{ sh: "echo new > b.txt" }][i - 1] ?? "Done"); assert.equal(good.seen.length, 2, good.lines); assert.doesNotMatch(good.lines, /Not proved/); assert.equal(good.code, 0)
    const none = await turn(t, host, {}, (i) => [{ sh: "echo new > b.txt" }][i - 1] ?? "Done"); assert.equal(none.seen.length, 2, none.lines); assert.equal(none.code, 0)
  })
}

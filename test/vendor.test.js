// `vendor.mjs --check` says what is new upstream and writes nothing. Local repos stand in for the sources.
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

function world(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-check-")), root = path.join(dir, "repo"), script = path.join(root, "scripts/vendor.mjs"), list = path.join(root, "plugin/vendor/sources.json")
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.mkdirSync(path.dirname(script), { recursive: true }); fs.mkdirSync(path.dirname(list), { recursive: true })
  fs.copyFileSync(path.resolve(import.meta.dirname, "../scripts/vendor.mjs"), script)
  const upstream = (name) => {
    const at = path.join(dir, name), git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-C", at, ...a], { encoding: "utf8" }).trim()
    fs.mkdirSync(at); git("init", "-q", "-b", "main")
    const commit = (file, subject) => { const f = path.join(at, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, `${subject}\n`); git("add", "."); git("commit", "-qm", subject); return git("rev-parse", "--short", "HEAD") }
    return { repo: pathToFileURL(at).href, commit, git }
  }
  const run = (sources, ...args) => {
    fs.writeFileSync(list, JSON.stringify(sources))
    const before = fs.readdirSync(root, { recursive: true }).sort(), r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" })
    assert.deepEqual(fs.readdirSync(root, { recursive: true }).sort(), before, "no file added or removed")
    assert.equal(fs.readFileSync(list, "utf8"), JSON.stringify(sources), "sources.json untouched")
    return r
  }
  const linked = (sources, ...args) => {
    fs.writeFileSync(list, JSON.stringify(sources)); fs.symlinkSync(root, path.join(dir, "link"))
    return spawnSync(process.execPath, [path.join(dir, "link/scripts/vendor.mjs"), ...args], { encoding: "utf8" })
  }
  return { upstream, run, linked }
}

test("--check lists, per source, only the newer commits that touch what we copy", (t) => {
  const w = world(t), all = w.upstream("all"), one = w.upstream("one"), same = w.upstream("same")
  const pinned = { all: all.commit("skills/a/SKILL.md", "start a"), one: one.commit("skills/kept/SKILL.md", "start kept"), same: same.commit("skills/s/SKILL.md", "start s") }
  all.commit("skills/a/notes.md", "change a"); all.commit("skills/b/SKILL.md", "add b"); all.commit("skills/README.md", "readme in from"); all.commit("docs/x.md", "docs only")
  one.commit("skills/other/SKILL.md", "change other"); one.commit("skills/kept/SKILL.md", "change kept")
  same.commit("README.md", "readme only")
  const r = w.run({
    all: { repo: all.repo, commit: pinned.all, from: ["skills"] },
    one: { repo: one.repo, commit: pinned.one, from: ["skills"], only: ["kept"] },
    same: { repo: same.repo, commit: pinned.same, from: ["skills"] },
  }, "--check")
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, new RegExp(`^all: 2 newer commits since ${pinned.all}\\n  \\w+ \\d{4}-\\d\\d-\\d\\d add b\\n  \\w+ \\S+ change a\\n`, "m"))
  assert.match(r.stdout, new RegExp(`^one: 1 newer commit since ${pinned.one}\\n  \\w+ \\S+ change kept\\n`, "m"))
  assert.match(r.stdout, new RegExp(`^same: nothing new for our skills since ${pinned.same}$`, "m"))
})

test("--check says which source it could not check, goes on, and fails", (t) => {
  const w = world(t), up = w.upstream("up"), pinned = up.commit("skills/a/SKILL.md", "start")
  const r = w.run({ gone: { repo: up.repo, commit: "0000000", from: ["skills"] }, up: { repo: up.repo, commit: pinned, from: ["skills"] } }, "--check")
  assert.equal(r.status, 1)
  assert.match(r.stderr, /^gone: could not check/m)
  assert.match(r.stdout, /^up: nothing new/m)
})

test("a mistyped option copies nothing", (t) => {
  const w = world(t), r = w.run({ x: { repo: "file:///nowhere", commit: "0000000", from: ["skills"] } }, "--chek")
  assert.equal(r.status, 1)
  assert.match(r.stderr, /--check/)
})

test("--check prints upstream subjects without control or hidden characters", (t) => {
  const w = world(t), up = w.upstream("up"), pinned = up.commit("skills/a/SKILL.md", "start")
  up.commit("skills/a/SKILL.md", "fix\rfake: nothing new\x1b[2K\u202e" + "x".repeat(500))
  const r = w.run({ up: { repo: up.repo, commit: pinned, from: ["skills"] } }, "--check")
  assert.doesNotMatch(r.stdout, /[\r\x1b\u202e]/)
  assert.ok(r.stdout.split("\n").every((line) => line.length < 250))
})

test("--check sees a merge that takes back a pinned change", (t) => {
  const w = world(t), up = w.upstream("up")
  up.commit("skills/a/SKILL.md", "start"); up.git("branch", "old")
  const pinned = up.commit("skills/a/SKILL.md", "pinned change")
  up.git("switch", "-q", "old"); up.commit("other.txt", "unrelated"); up.git("switch", "-q", "main")
  up.git("merge", "-q", "--no-ff", "--no-commit", "old"); up.git("checkout", "old", "--", "skills"); up.git("commit", "-qm", "merge that takes the old skills")
  const r = w.run({ up: { repo: up.repo, commit: pinned, from: ["skills"] } }, "--check")
  assert.match(r.stdout, /merge that takes the old skills/)
})

test("--check does not call a rewritten history current", (t) => {
  const w = world(t), up = w.upstream("up")
  up.commit("skills/a/SKILL.md", "start")
  const pinned = up.commit("skills/a/SKILL.md", "later removed"); up.git("tag", "v1"); up.git("reset", "-q", "--hard", "HEAD~1")
  const r = w.run({ up: { repo: up.repo, commit: pinned, from: ["skills"] } }, "--check")
  assert.equal(r.status, 1)
  assert.match(r.stderr, /^up: could not check.*no longer on the default branch/m)
  assert.doesNotMatch(r.stdout, /nothing new/)
})

test("--check works from a checkout reached through a link, as the temp folder of macOS is", (t) => {
  const w = world(t), up = w.upstream("up"), pinned = up.commit("skills/a/SKILL.md", "start")
  const r = w.linked({ up: { repo: up.repo, commit: pinned, from: ["skills"] } }, "--check")
  assert.match(r.stdout, /^up: nothing new/m)
})

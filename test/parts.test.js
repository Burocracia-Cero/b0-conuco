// The parts stay few, documented and self-contained.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { print } from "../scripts/vendor.mjs"

const root = path.resolve(import.meta.dirname, ".."), skills = path.join(root, "plugin/skills"), read = (...p) => fs.readFileSync(path.join(...p), "utf8")
const names = fs.readdirSync(skills)

test("at most 12 skills, each with a name and a short description", () => {
  assert.ok(names.length <= 12)
  for (const n of names) {
    const text = read(skills, n, "SKILL.md")
    assert.match(text, new RegExp(`^name: ${n}$`, "m"))
    assert.ok(text.match(/^description: (.+)$/m)[1].length < 400, n)
  }
})

test("every playbook the front door names exists, and no other", () => {
  const named = [...new Set([...read(skills, "conuco/SKILL.md").matchAll(/(\w+\.md)`/g)].map((m) => m[1]))].sort()
  assert.deepEqual(fs.readdirSync(path.join(skills, "conuco/playbooks")).sort(), named)
})

const vendor = path.join(root, "plugin/vendor"), sources = JSON.parse(read(vendor, "sources.json"))
const theirs = Object.keys(sources).flatMap((n) => fs.readdirSync(path.join(vendor, n)).filter((id) => id !== "LICENSE").map((id) => ({ id, dir: path.join(vendor, n, id) })))

test("the playbooks are short and point only to playbooks and skills that exist", () => {
  const dir = path.join(skills, "conuco/playbooks"), all = fs.readdirSync(dir), ids = new Set([...names, ...theirs.map((t) => t.id)])
  for (const f of [...all.map((x) => path.join(dir, x)), path.join(skills, "conuco/SKILL.md"), path.join(root, "plugin/agents/worker.md"), path.join(root, "plugin/agents/architect.md")]) {
    const text = read(f)
    assert.ok(text.split(/\s+/).length < (f.endsWith("SKILL.md") ? 1200 : 800), f)
    for (const [, x] of text.matchAll(/`([a-z]+\.md)`/g)) assert.ok(all.includes(x), `${f} points to ${x}`)
    for (const [, x] of text.matchAll(/(?:[Ll]oad|the) `([a-z][a-z-]+)`(?! (?:tool|with))/g)) assert.ok(ids.has(x), `${f} names the skill ${x}`)
  }
  for (const row of read(skills, "conuco/SKILL.md").match(/\| Stage[\s\S]*?\n\n/)[0].matchAll(/`([a-z-]+)`/g)) assert.ok(ids.has(row[1]), row[1])
  for (const [, x] of read(dir, "autopilot.md").matchAll(/^\| `([a-z-]+)` \|/gm)) assert.ok(ids.has(x), x)
})

test("the skills of others are word for word, licensed, and named only once", () => {
  for (const [n, s] of Object.entries(sources)) {
    assert.match(read(vendor, n, "LICENSE"), /Permission is hereby granted/)
    assert.equal(print(path.join(vendor, n)), s.print, `${n} was edited. Put it back, or run scripts/vendor.mjs to update it`)
    assert.ok(read(root, "plugin/CREDITS.md").includes(s.commit), n)
  }
  const ids = [...names, ...theirs.map((t) => t.id)]; assert.equal(new Set(ids).size, ids.length)
})

test("the autopilot knows every skill that stops for the user", () => {
  // The ones that /conuco does not run as a stage, or that never stop. A new or renamed skill has to be put in one of the two lists.
  const byHand = ["ask-matt", "grill-me", "grill-with-docs", "retro", "setup-matt-pocock-skills", "teach", "to-questionnaire", "wait-what", "wizard", "writing-for-agents", "humanizer", "ponytail", "implement-spec"]
  const known = [...read(skills, "conuco/playbooks/autopilot.md").matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1])
  assert.deepEqual([...known, ...byHand].sort(), theirs.map((t) => t.id).sort())
})

test("seven roles, short, and the front door knows each one", () => {
  const dir = path.join(root, "plugin/agents"), door = read(skills, "conuco/SKILL.md"), all = fs.readdirSync(dir).filter((f) => !f.startsWith("_"))
  assert.equal(all.length, 7)
  for (const f of all) {
    const text = read(dir, f)
    assert.ok(text.split(/\s+/).length < 450, f); assert.match(text, /^files: (read|write)$/m)
    assert.ok(text.match(/^description: "(.+)"$/m)[1].length < 190, f); assert.ok(door.includes(`\`${text.match(/^name: (.+)$/m)?.[1] ?? `conuco-${f.slice(0, -3)}`}\``), f)
  }
  for (const f of fs.readdirSync(path.join(skills, "conuco/playbooks"))) for (const [, r] of read(skills, "conuco/playbooks", f).matchAll(/`conuco-(\w+)`/g)) assert.ok(all.includes(`${r}.md`), `${f} calls conuco-${r}`)
})

test("no dependencies, and the changelog knows this version", () => {
  const p = JSON.parse(read(root, "package.json"))
  assert.equal(p.dependencies, undefined)
  assert.equal(JSON.parse(read(root, ".claude-plugin/plugin.json")).version, p.version, "Claude Code sees an update only when this changes")
  assert.match(read(root, "CHANGELOG.md"), new RegExp(`^## ${p.version.replaceAll(".", "\\.")}\\b`, "m"))
})

// The parts stay few, documented and self-contained.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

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
  const named = [...read(skills, "conuco/SKILL.md").matchAll(/\| `(\w+\.md)` \|/g)].map((m) => m[1]).sort()
  assert.deepEqual(fs.readdirSync(path.join(skills, "conuco/playbooks")).sort(), named)
})

test("the playbooks are short and point only to playbooks that exist", () => {
  const dir = path.join(skills, "conuco/playbooks"), all = fs.readdirSync(dir)
  for (const f of [...all.map((x) => path.join(dir, x)), path.join(skills, "conuco/SKILL.md")]) {
    const text = read(f)
    assert.ok(text.split(/\s+/).length < (f.endsWith("SKILL.md") ? 1000 : 650), f)
    for (const [, x] of text.matchAll(/`([a-z]+\.md)`/g)) assert.ok(all.includes(x), `${f} points to ${x}`)
  }
  const stages = read(skills, "conuco/SKILL.md").match(/^`align`.*$/m)[0].match(/\w+/g)
  for (const s of stages) assert.ok(all.includes(`${s}.md`), s)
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
  assert.match(read(root, "CHANGELOG.md"), new RegExp(`^## ${p.version.replaceAll(".", "\\.")}\\b`, "m"))
})

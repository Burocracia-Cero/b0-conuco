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

test("no dependencies, and the changelog knows this version", () => {
  const p = JSON.parse(read(root, "package.json"))
  assert.equal(p.dependencies, undefined)
  assert.match(read(root, "CHANGELOG.md"), new RegExp(`^## ${p.version.replaceAll(".", "\\.")}\\b`, "m"))
})

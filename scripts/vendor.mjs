// Copies the skills of other authors into plugin/vendor, word for word, at the commit in sources.json.
// To update one: change its commit, run `node scripts/vendor.mjs`, read the diff, and check playbooks/autopilot.md against it.
import { execFileSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "../plugin/vendor"), file = path.join(root, "sources.json")
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name))).sort()
/** One fingerprint for a whole folder, so a test sees any change to a copied text. */
export const print = (dir) => { const h = crypto.createHash("sha256"); for (const f of files(dir)) h.update(`${f}\0`).update(fs.readFileSync(path.join(dir, f))); return h.digest("hex").slice(0, 16) }

if (process.argv[1] === import.meta.filename) {
  const sources = JSON.parse(fs.readFileSync(file, "utf8"))
  for (const [name, s] of Object.entries(sources)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-vendor-")), git = (...a) => execFileSync("git", ["-C", tmp, ...a], { stdio: ["ignore", "ignore", "inherit"] })
    try {
      execFileSync("git", ["clone", "-q", s.repo, tmp], { stdio: "inherit" }); git("checkout", "-q", s.commit)
      const out = path.join(root, name); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out)
      fs.copyFileSync(path.join(tmp, "LICENSE"), path.join(out, "LICENSE"))
      for (const from of s.from) for (const id of fs.readdirSync(path.join(tmp, from)))
        if (fs.existsSync(path.join(tmp, from, id, "SKILL.md")) && (!s.only || s.only.includes(id))) fs.cpSync(path.join(tmp, from, id), path.join(out, id), { recursive: true })
      s.print = print(out); console.log(name, s.commit, fs.readdirSync(out).length - 1, "skills")
    } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  }
  fs.writeFileSync(file, JSON.stringify(sources, null, 2) + "\n")
}

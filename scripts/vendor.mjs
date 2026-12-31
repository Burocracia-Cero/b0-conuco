// Copies the skills of other authors into plugin/vendor, word for word, at the commit in sources.json.
// `--check` only says which newer commits touch what is copied, and writes nothing here.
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

/** Text from upstream, safe to print: no control or hidden characters, one short line. */
const clean = (text) => text.replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, 200)

/** The commits of the default branch since the pinned one that touch a skill we copy, or could: a new one in a `from` folder counts. */
function newer(s) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-check-"))
  const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: "pipe", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }) // never wait for a password
  try {
    git("clone", "-q", "--bare", "--filter=blob:none", s.repo, tmp) // history only, no file contents
    try { git("-C", tmp, "merge-base", "--is-ancestor", s.commit, "HEAD") }
    catch (e) { throw e.status === 1 ? new Error(`${s.commit} is no longer on the default branch: upstream rewrote its history`) : e }
    // shortcut: a `from` folder without SKILL.md is not copied but still counts here; no source has one today
    const paths = s.from.flatMap((from) => (s.only ? s.only.map((id) => `${from}/${id}`) : [`:(glob)${from}/*/**`]))
    const log = (...a) => git("-C", tmp, "log", "--no-show-signature", ...a, "--format=%h %cs %s", `${s.commit}..HEAD`, "--", ...paths).split("\n").filter(Boolean).map(clean)
    const found = log()
    // A merge that takes a change back is hidden from the plain log, and the full one is noisy: only when the files differ.
    return found.length || !git("-C", tmp, "diff", "--name-only", "--no-renames", s.commit, "HEAD", "--", ...paths) ? found : log("--full-history")
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) { // node resolves links in one and not in the other
  const args = process.argv.slice(2).join(" ")
  if (args && args !== "--check") { console.error("Usage: node scripts/vendor.mjs [--check]"); process.exit(1) } // a typo must not copy
  const sources = JSON.parse(fs.readFileSync(file, "utf8"))
  if (args) for (const [name, s] of Object.entries(sources)) {
    try {
      const found = newer(s)
      console.log(found.length ? `${name}: ${found.length} newer commit${found.length > 1 ? "s" : ""} since ${s.commit}\n  ${found.join("\n  ")}` : `${name}: nothing new for our skills since ${s.commit}`)
    } catch (e) { process.exitCode = 1; console.error(`${name}: could not check. ${clean(e.stderr?.trim().split("\n").at(-1) || e.message)}`) }
  }
  else {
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
}

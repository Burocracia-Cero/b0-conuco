// The Quality Bar at the end of a turn, the same on every Host. If files changed, the repo's `check` runs.
// It passes: silence. It fails: the agent goes back, a few times, to fix it or to say what is not proved.
// It knows nothing about a Host: an adapter calls `begin` and `stop`, and shows what they return.
import { execFileSync, spawn } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export const LIMIT = { returns: 3, ms: 120_000 }
const STORE = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local/state"), "conuco/bar")

/** Runs a command and everything it started, then ends all of it. `hold.kill` stops it early. */
export function run(command, cwd, ms = 600_000, hold = {}) {
  return new Promise((res) => {
    const p = spawn("bash", ["-c", command], { cwd, detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1" } })
    let out = "", late = false; const add = (d) => { out = (out + d).slice(-200_000) }
    const kill = () => { try { process.kill(-p.pid, "SIGKILL") } catch {} }
    hold.kill = kill
    const t = setTimeout(() => { late = true; add(`\n(stopped after ${ms / 1000} s)`); kill() }, ms)
    p.stdout.on("data", add); p.stderr.on("data", add)
    p.on("error", (e) => { clearTimeout(t); res({ code: 127, out: String(e) }) })
    p.on("exit", (code) => { clearTimeout(t); setTimeout(() => { kill(); res({ code: code ?? 137, out, late }) }, 50) })
  })
}

const git = (cwd, args, env) => execFileSync("git", ["-c", "core.safecrlf=false", "-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256e6, env: { ...process.env, ...env } }).trim()
export const top = (cwd) => { try { return git(cwd, ["rev-parse", "--show-toplevel"]) } catch { return null } }
/** One name for all the files of the repo as they are now, whoever changed them and whether or not they are committed. */
export function snapshot(root) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conuco-bar-")), copy = path.join(dir, "index")
  try {
    const index = path.resolve(root, git(root, ["rev-parse", "--git-path", "index"]))
    if (fs.existsSync(index)) fs.copyFileSync(index, copy) // the user's own index is never touched
    git(root, ["add", "-A"], { GIT_INDEX_FILE: copy })
    return git(root, ["write-tree"], { GIT_INDEX_FILE: copy })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

/** The repo's `check`, in the task file it already has. `print` changes when somebody changes what it runs. */
export function findCheck(root) {
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8") } catch { return null } }
  const task = (files, has, command) => { for (const f of files) { const text = read(f); if (text && has(text)) return { command, file: f, print: hash(text) } } }
  const found = task(["mise.toml", ".mise.toml"], (t) => /^\s*\[tasks\.(check|"check")\]/m.test(t) || /^\s*\[tasks\]\s*$(?:\n(?!\s*\[).*)*?\n\s*check\s*=/m.test(t), "mise run check")
    ?? task(["justfile", "Justfile", ".justfile"], (t) => /^@?check\b[^\n:=]*:(?!=)/m.test(t), "just check")
    ?? task(["Makefile", "makefile", "GNUmakefile"], (t) => /^check\s*:(?!=)/m.test(t), "make check")
  if (found) return found
  let scripts; try { scripts = JSON.parse(read("package.json")).scripts } catch {}
  if (!scripts?.check) return null
  const runner = [["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lock", "bun"], ["bun.lockb", "bun"]].find(([f]) => fs.existsSync(path.join(root, f)))?.[1] ?? "npm"
  return { command: `${runner} run check`, file: "package.json", print: hash(JSON.stringify(scripts)) }
}
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)

const where = (id) => path.join(STORE, `${hash(id)}.json`)
const load = (id) => { try { return JSON.parse(fs.readFileSync(where(id), "utf8")) } catch { return null } }
const save = (id, s) => { fs.mkdirSync(STORE, { recursive: true }); const tmp = `${where(id)}.${process.pid}`; fs.writeFileSync(tmp, JSON.stringify(s)); fs.renameSync(tmp, where(id)) }
const log = (event, data) => fs.appendFileSync(path.join(STORE, "log.jsonl"), JSON.stringify({ ts: new Date().toISOString(), event, ...data }) + "\n")

/** Before the first step of a session: remembers how the files were. Later calls change nothing. */
export function begin(id, cwd) {
  const root = top(cwd); if (!root || load(id)) return
  for (const f of fs.existsSync(STORE) ? fs.readdirSync(STORE) : []) if (/^\w{16}\.json/.test(f) && Date.now() - fs.statSync(path.join(STORE, f)).mtimeMs > 14 * 864e5) fs.rmSync(path.join(STORE, f), { force: true })
  save(id, { root, settled: snapshot(root), check: findCheck(root)?.print ?? null, returns: 0 })
}

/**
 * At the end of a turn. Returns nothing (all good, or nothing to say), `{ back }`, the text that sends the agent
 * back to work, or `{ say }`, a line for the user, `mild` if nothing failed. `last` is the agent's last message; `hold.kill` stops the check.
 */
export async function stop(id, last = "", hold = {}, ms = LIMIT.ms) {
  const s = load(id); if (!s || !fs.existsSync(s.root)) return
  const now = snapshot(s.root); if (now === s.settled) return
  // A settled state is never checked again, so whatever happens here cannot repeat by itself.
  const settle = (event, tree, more = {}) => { log(event, { root: s.root, returns: s.returns, ...more }); save(id, { ...s, settled: tree, failed: undefined, returns: 0, ...(event === "no-check" && { told: true }) }) }
  const c = findCheck(s.root)
  if (/^[\s>*_#-]*not proved\b[\s*_]*:/im.test(last)) return settle("declared", now) // the agent already said it, to the user
  if (!c) { settle("no-check", now); return s.told ? undefined : { mild: true, say: "Conuco: files changed, and this repo has no `check`, so no program proved them. Ask for one: a task named `check` in package.json, Makefile, justfile or mise.toml that runs the quick tests." } }
  // An agent could write into the check a command that it may not run itself, and have it run here.
  if (c.print !== s.check) { settle("check-changed", now); return { say: `Not proved: what \`${c.command}\` runs was changed in this session (${c.file}), so Conuco did not run it. Look at that change. A new session will use it.` } }
  const r = await run(c.command, s.root, ms, hold)
  if (hold.stopped) return // the user interrupted: say nothing and check again next time
  const after = snapshot(s.root) // a check may format files
  if (r.code === 0) return settle("passed", after)
  if (r.late) { settle("too-long", after); return { say: `Not proved: \`${c.command}\` did not finish in ${ms / 1000} s. It runs after every change, so it should be the quick one.` } }
  if (s.returns >= LIMIT.returns || now === s.failed) { settle("gave-up", after, { code: r.code }); return { say: `Not proved: \`${c.command}\` still fails (exit ${r.code}).` } }
  save(id, { ...s, failed: after, returns: s.returns + 1 }); log("sent-back", { root: s.root, code: r.code })
  return { back: `Files changed and the repo's check fails, so this is not finished yet. \`${c.command}\` ended with ${r.code}:\n\n${r.out.trim().slice(-2000)}\n\nFix the cause; do not weaken a test or the check. If you cannot, if it failed before your change, or if you are waiting for the user, end your answer with one line: "Not proved: <what, and why>".` }
}

const PROOF = `Before this reaches the main branch, prove the change. For what you changed:
- A bug: a test that failed before the fix and passes now.
- New behavior: a test that shows it.
- A refactor: the same tests pass, not edited and not deleted. If there were none, write them against the old code first.
- No test makes sense (looks, an outside service): use the real thing and keep a screenshot, or the command and what it printed.
- An agent that did not write the code tried to break it. A finding counts only if a command shows it.
- It touches login, permissions, payments, deleting data or secrets: also a security review, and the risk in the first lines of the pull request.
Put the evidence in the pull request, or in the commit message if there is none. What you could not prove goes there as "Not proved: <what, and why>". If this is already done, run the command again.`
const TRIVIAL = /(^|\/)(docs?\/.*|(README|CHANGELOG|LICENSE)[^/]*)$|\.(md|mdx|txt|rst|png|jpe?g|gif|webp|svg|ico)$/i, AGENTS = /(^|\/)(AGENTS|CLAUDE|SKILL)\.md$|(^|\/)(\.claude|\.opencode|\.agents|skills|agents|commands|prompts)\//i

/** Before a shell command. The first time a branch is about to reach main, returns what the bar asks for. Files decide what is trivial, not the agent. */
export function publish(id, command, cwd) {
  const pr = /\bgh\s+pr\s+(create|merge|ready)\b/.test(command) && !/\s(--draft|-d|--help|--undo)\b/.test(command), push = /\bgit\b[^;&|\n]*\spush\b/.test(command)
  if (!pr && !push) return
  const s = load(id), root = top(cwd), ask = (...a) => { try { return git(root, a) } catch { return "" } }; if (!s || !root) return
  const main = ask("symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, "") || ["main", "master"].find((b) => ask("rev-parse", "--verify", "-q", `refs/heads/${b}`)) || "main"
  const branch = ask("branch", "--show-current"), key = `${root}#${branch}`
  if (push && !pr && branch !== main && !new RegExp(`[\\s:/]${main.replace(/\W/g, "\\$&")}(\\s|$|["';&|])`).test(command)) return
  if (s.asked?.includes(key)) return
  const base = ask("merge-base", "HEAD", `refs/remotes/origin/${main}`) || (branch !== main && ask("merge-base", "HEAD", `refs/heads/${main}`))
  const files = base ? ask("diff", "--name-only", base, "HEAD").split("\n").filter(Boolean) : null
  if (files?.every((f) => TRIVIAL.test(f) && !AGENTS.test(f))) return
  save(id, { ...s, asked: [...(s.asked ?? []), key] }); log("asked-for-proof", { root, branch })
  return PROOF
}

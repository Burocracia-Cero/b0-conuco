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

const git = (cwd, args) => execFileSync("git", ["--no-optional-locks", "-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256e6 }).trim()
export const top = (cwd) => { try { return git(cwd, ["rev-parse", "--show-toplevel"]) } catch { return null } }
/**
 * One name for all the files of the repo as they are now, committed or not. It only reads: no index, object or hook of
 * the repo is touched. Git says which files differ from its index, and only those are read here.
 */
export function snapshot(root) {
  const list = (...a) => git(root, a).split("\0").filter(Boolean), files = new Map()
  for (const l of list("ls-files", "-s", "-z")) { const [, mode, id, f] = l.match(/^(\d+) (\w+) \d\t([\s\S]*)$/); files.set(f, `${mode} ${id}`) }
  for (const f of new Set([...list("diff-files", "--name-only", "-z"), ...list("ls-files", "-o", "--exclude-standard", "-z")])) {
    const at = path.join(root, f), st = fs.lstatSync(at, { throwIfNoEntry: false })
    if (!st) { files.delete(f); continue }
    try {
      if (st.isDirectory()) { files.set(f, `repo ${top(at) === fs.realpathSync(at) ? snapshot(at) : ""}`); continue } // a submodule, or a repo inside this one
      const text = st.isSymbolicLink() ? Buffer.from(fs.readlinkSync(at)) : st.size > 5e6 ? null : fs.readFileSync(at)
      const id = text ? crypto.createHash("sha1").update(`blob ${text.length}\0`).update(text).digest("hex") : `${st.size} ${st.mtimeMs}` // as git names it, so a commit changes nothing
      files.set(f, `${st.isSymbolicLink() ? "120000" : st.mode & 0o100 ? "100755" : "100644"} ${id}`)
    } catch { files.set(f, "unreadable") }
  }
  return hash([...files].map(([f, x]) => `${f}\0${x}`).sort().join("\0"))
}

/** The repo's `check`, in the task file it already has. `print` changes when somebody changes what it runs. */
export function findCheck(root) {
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8") } catch { return null } }
  const task = (files, has, command) => { for (const f of files) { const text = read(f); if (text && has(text)) return { command, file: f, print: hash(text) } } }
  const mise = (t) => { let at = ""; return t.split("\n").some((l) => { const h = l.match(/^\s*\[\s*([^\[\]]+?)\s*\]\s*(#.*)?$/); if (h) at = h[1].replaceAll('"', ""); return h ? at === "tasks.check" : new RegExp(at === "tasks" ? '^\\s*"?check"?\\s*[.=]' : at ? "(?!)" : '^\\s*tasks\\."?check"?\\s*[.=]').test(l) }) }
  const found = task(["mise.toml", ".mise.toml"], mise, "mise run check")
    ?? task(["justfile", "Justfile", ".justfile"], (t) => /^@?check(?![\w-])(?!\s*:=)[^\n]*?:(?!=)|^alias\s+check\s*:=/m.test(t), "just check")
    ?? task(["GNUmakefile", "makefile", "Makefile"], (t) => /^([\w.-]+[ \t]+)*check([ \t]+[\w.-]+)*[ \t]*:(?!=)/m.test(t), "make check")
  if (found) return found
  let scripts; try { scripts = JSON.parse(read("package.json")).scripts } catch {}
  if (!scripts?.check) return null
  const runner = [["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lock", "bun"], ["bun.lockb", "bun"]].find(([f]) => fs.existsSync(path.join(root, f)))?.[1] ?? "npm"
  // Only the scripts that `check` can reach: a new `dev` script is nobody's business here.
  const used = new Set(["check"]); for (const n of used) for (const x of Object.keys(scripts)) if (x === `pre${n}` || x === `post${n}` || new RegExp(`(^|[\\s"';&|])${x.replace(/\W/g, "\\$&")}($|[\\s"';&|])`).test(scripts[n])) used.add(x)
  return { command: `${runner} run check`, file: "package.json", print: hash(JSON.stringify([...used].sort().map((n) => [n, scripts[n]]))) }
}
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)

const where = (id) => path.join(STORE, `${hash(id)}.json`)
const load = (id) => { try { return JSON.parse(fs.readFileSync(where(id), "utf8")) } catch { return null } }
const save = (id, s) => { fs.mkdirSync(STORE, { recursive: true }); const tmp = `${where(id)}.${process.pid}`; fs.writeFileSync(tmp, JSON.stringify(s)); fs.renameSync(tmp, where(id)) }
const log = (event, data) => fs.appendFileSync(path.join(STORE, "log.jsonl"), JSON.stringify({ ts: new Date().toISOString(), event, ...data }) + "\n")

/** When the user sends something. What changed since the last turn ended is the user's, not the agent's; a turn that was cut off still owes its proof. */
export function begin(id, cwd) {
  const s = load(id)
  if (s) { if (!fs.existsSync(s.root)) return; return save(id, { ...s, ...(!s.open && { settled: snapshot(s.root), open: true }), ...(s.seen && { check: s.seen, seen: undefined }) }) }
  const root = top(cwd); if (!root) return
  for (const f of fs.existsSync(STORE) ? fs.readdirSync(STORE) : []) if (/^\w{16}\.json/.test(f) && Date.now() - fs.statSync(path.join(STORE, f)).mtimeMs > 14 * 864e5) fs.rmSync(path.join(STORE, f), { force: true })
  save(id, { root, settled: snapshot(root), open: true, check: findCheck(root)?.print ?? null, returns: 0 })
}

/**
 * At the end of a turn. Returns nothing (all good, or nothing to say), `{ back }`, the text that sends the agent
 * back to work, or `{ say }`, a line for the user, `mild` if nothing failed. `last` is the agent's last message; `hold.kill` stops the check.
 */
export async function stop(id, last = "", hold = {}, ms = LIMIT.ms) {
  const s = load(id); if (!s || !fs.existsSync(s.root)) return
  const now = snapshot(s.root)
  if (now === s.settled) return save(id, { ...s, open: false })
  // A settled state is never checked again, so whatever happens here cannot repeat by itself.
  const settle = (event, more = {}) => { log(event, { root: s.root, returns: s.returns }); save(id, { ...s, settled: now, open: false, failed: undefined, returns: 0, ...more }) }
  const c = findCheck(s.root)
  if (!c) { settle("no-check", { told: true }); return s.told ? undefined : { mild: true, say: "Conuco: files changed, and this repo has no `check`, so no program proved them. Ask for one: a task named `check` in package.json, Makefile, justfile or mise.toml that runs the quick tests." } }
  // An agent could write into the check a command that it may not run itself, and have it run here. The user sees this first.
  if (c.print !== s.check) {
    settle("check-changed", { seen: c.print })
    if (!s.check) return { mild: true, say: `Conuco: this repo now has a \`check\` (${c.file}). It runs from your next message on.` }
    return { say: `Not proved: the tasks in ${c.file} changed in this session, so Conuco did not run \`${c.command}\`. Look at that change. It runs from your next message on.` }
  }
  const r = await run(c.command, s.root, ms, hold)
  if (hold.stopped) return // the user interrupted: say nothing, and the turn stays open
  if (r.code === 0) return settle("passed")
  if (r.late) { settle("too-long"); return { say: `Not proved: \`${c.command}\` did not finish in ${ms / 1000} s. It runs after every change, so it should be the quick one.` } }
  // Saying so ends the turn, but only once the agent has seen the failure, and only if it says something.
  if (s.returns && /^[\s>*_#-]*not proved\b[\s*_]*:(?![\s*_]*(nothing|none|nada|n\/a)\b)[\s*_]*\S/im.test(last)) return settle("declared")
  if (s.returns >= LIMIT.returns || now === s.failed) { settle("gave-up"); return { say: `Not proved: \`${c.command}\` still fails (exit ${r.code}).` } }
  save(id, { ...s, failed: snapshot(s.root), returns: s.returns + 1 }); log("sent-back", { root: s.root, code: r.code }) // after the check, which may write files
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
// Only what cannot run. Text that agents obey is not just text.
const TRIVIAL = /\.(md|rst|adoc|png|jpe?g|gif|webp|ico|pdf)$|(^|\/)(LICENSE|NOTICE|AUTHORS)(\.txt)?$/i, AGENTS = /(^|\/)(AGENTS|CLAUDE|SKILL)\.md$|(^|\/)(\.claude|\.opencode|\.agents|skills|agents|commands|prompts)\//i

/** The simple commands of a shell line, as words. Quotes are removed, comments are dropped, and an operator starts a new one. */
function commands(line) {
  const all = [[]]; let word = null
  const end = () => { if (word !== null) all.at(-1).push(word); word = null }
  for (const [, comment, single, double, escaped, op, space, char] of line.matchAll(/((?<=^|\s)#[^\n]*)|'([^']*)'|"((?:\\[\s\S]|[^"\\])*)"|\\([\s\S])|(&&|\|\||[;|&()\n])|(\s+)|([\s\S])/g)) {
    if (comment !== undefined) continue
    if (op) { end(); all.push([]) } else if (space) end()
    else word = (word ?? "") + (single ?? double ?? escaped ?? char)
  }
  end(); return all.map((c) => c.slice(Math.max(0, c.findIndex((w) => !/^\w+=/.test(w) && !["sudo", "command", "env", "time"].includes(w))))).filter((c) => c.length)
}
/** The words after the options that come before a subcommand: `git -C x push` and `gh -R o/r pr create`. */
const after = (words, takesValue) => { let i = 1; while (words[i]?.startsWith("-")) i += takesValue.includes(words[i]) ? 2 : 1; return words.slice(i) }

/** Before a shell command. The first time a branch is about to reach main, returns what the bar asks for. Files decide what is trivial, not the agent. */
export function publish(id, line, cwd) {
  if (!/\b(push|pr)\b/.test(line)) return
  const s = load(id), root = top(cwd), ask = (...a) => { try { return git(root, a) } catch { return "" } }; if (!s || !root) return
  const main = ask("symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, "") || ["main", "master"].find((b) => ask("rev-parse", "--verify", "-q", `refs/heads/${b}`)) || "main"
  let branch = ask("branch", "--show-current"), elsewhere = false, hit = false
  for (const c of commands(line)) {
    if (c[0] === "git") {
      const [sub, ...a] = after(c, ["-C", "-c", "--git-dir", "--work-tree"]), names = a.filter((w) => !w.startsWith("-"))
      if ((sub === "switch" || sub === "checkout") && names.length && !a.includes("--")) branch = names[0] // later commands of this line run there
      if (sub !== "push" || a.some((w) => ["--delete", "-d", "--tags"].includes(w))) continue
      const to = names.slice(1).map((r) => r.replace(/^\+/, "").split(":").at(-1).replace(/^refs\/heads\//, "")).map((r) => (r === "HEAD" ? branch : r))
      hit ||= a.some((w) => w === "--all" || w === "--mirror") || (to.length ? to.includes(main) : branch === main)
    } else if (c[0] === "gh") {
      const [group, sub, ...a] = after(c, ["-R", "--repo"]), value = (...n) => { const i = a.findIndex((w) => n.some((x) => w === x || w.startsWith(`${x}=`))); return i < 0 ? "" : a[i].includes("=") ? a[i].split("=")[1] : a[i + 1] }
      if (group !== "pr" || a.includes("--help")) continue
      if (sub === "create" || sub === "new") {
        const texts = new Set(["-t", "--title", "-b", "--body"].map((n) => a.indexOf(n) + 1).filter(Boolean)), draft = a.some((w, i) => !texts.has(i) && (w === "-d" || w === "--draft"))
        hit ||= !draft && [main, ""].includes(value("--base", "-B"))
      } else if (sub === "merge" || (sub === "ready" && !a.includes("--undo"))) { hit = true; elsewhere ||= a.some((w) => /^(\d+|https?:.*)$/.test(w)) || branch === main }
    }
  }
  const key = `${root}#${branch}`; if (!hit || s.asked?.includes(key)) return
  const base = ask("merge-base", "HEAD", `refs/remotes/origin/${main}`) || (branch !== main && ask("merge-base", "HEAD", `refs/heads/${main}`)), names = (text) => text.split("\0").filter(Boolean)
  // What is not committed yet counts: the same line may commit it.
  const files = base && !elsewhere ? [...names(ask("diff", "--name-only", "--no-renames", "-z", base)), ...names(ask("ls-files", "-o", "--exclude-standard", "-z"))] : null
  if (files && (files.length || !/\b(merge|pull|rebase|cherry-pick|am|apply)\b/.test(line)) && files.every((f) => TRIVIAL.test(f) && !AGENTS.test(f))) return
  save(id, { ...s, asked: [...(s.asked ?? []), key] }); log("asked-for-proof", { root, branch })
  return PROOF
}

// Conuco for OpenCode. Adds:
//   /conuco <goal>              the front door: picks a playbook and works
//   /ralph <goal>               agree on checks, then loop in the background until a program says it is done
//   /ralph status | stop        no model involved
//   /catch-up                   what changed and what waits for the user
//   /grilling, /to-spec, ...    each skill by itself, as its author wrote it
//   tool ralph_start            what the model calls once the checks are written
//   the Quality Bar (../bar.js)  in every session: files changed, so the repo's `check` runs before the turn ends
// plus the skills in ../skills, those of other authors in ../vendor, and the agents in ../agents: architect and conuco-<role>.
// Options: a model for each role, { worker, reviewer, scout, architect, critic, security, tester }, and the
// same with "-hard" for the difficult cases, as "provider/model" or "provider/model#variant".
import { execFileSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { begin, publish, run, stop } from "../bar.js"
import { ralph, preflight, ProviderError, LIMITS } from "../ralph.js"

const STATE = path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local/state"), "conuco/ralph")
const SKILLS = path.join(import.meta.dirname, "../skills"), AGENTS = path.join(import.meta.dirname, "../agents"), VENDOR = path.join(import.meta.dirname, "../vendor")
// Skills that interview a person or start a whole piece of work. A helper or a loop has nobody to answer.
const TALK = new Set(["conuco", "ask-matt", "grilling", "grill-me", "grill-with-docs", "handoff", "implement-spec", "improve-codebase-architecture", "retro", "setup-matt-pocock-skills", "teach", "to-questionnaire", "to-spec", "to-tickets", "triage", "wait-what", "wayfinder"])
const USUAL = ["tdd", "ponytail"] // what a step of a loop loads if it names nothing
// OpenCode loads one copy of a plugin per folder, and a loop's sessions live in another folder than the one that started them.
const shared = (globalThis[Symbol.for("conuco.ralph")] ??= { loops: new Map(), sessions: new Map(), active: new Map() })

const TESTS = /(^|\/)(tests?|__tests__|specs?|e2e|cypress|__snapshots__)\/|(^|\/)(test_[^/]*|conftest)\.py$|_test\.\w+$|[._-](test|spec|cy)\.\w+$|\.snap$/
const LOCKS = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "*.lock", "go.sum"].map((x) => `:(exclude,glob)**/${x}`)
const FATAL = /auth|credential|no-route|not-?found|unavailable: |invalid api key|not (connected|logged in)/i
const RETRY = /limit|quota|overload|rate|timeout|temporar|network|socket|fetch|ENOTFOUND|EAI_AGAIN|ECONN/i

const model = (s) => { const [ref, variant] = String(s).split("#"), i = ref.indexOf("/"); return { providerID: ref.slice(0, i), id: ref.slice(i + 1), ...(variant && { variant }) } }
/** The header of a skill. A value can be on its line, in quotes, or folded over the indented lines below. */
const front = (text) => {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  const get = (k) => { const v = m[1].match(new RegExp(`^${k}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)$`, "m"))?.[1]; return v?.replace(/^[>|]-?\n/, "").replace(/\s*\n\s*/g, " ").trim().replace(/^"([\s\S]*)"$/, (_, x) => x.replaceAll('\\"', '"')) }
  return { body: m[2].trim(), get }
}
const git = (cwd, ...a) => execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "advice.detachedHead=false", "-c", "core.quotePath=false", "-C", cwd, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256e6 }).trim()
const tryGit = (...a) => { try { return git(...a) } catch { return null } }
/** Git inside a loop's copy. What the setup left there is ignored, next to the user's own ignore rules. */
const inside = (dir) => (...a) => git(path.join(dir, "repo"), "-c", `core.excludesFile=${path.join(dir, "ignore")}`, ...a)
/** A tool may create a repo inside the copy. Git would save only a pointer to it, so its files become ordinary files. */
function adopt(wt, g) {
  const found = execFileSync("find", [wt, "-name", "node_modules", "-prune", "-o", "-mindepth", "2", "-type", "d", "-name", ".git", "-print", "-prune"], { encoding: "utf8" }).split("\n").filter(Boolean)
  for (const d of found) { try { g("check-ignore", "-q", path.dirname(d)) } catch { fs.rmSync(d, { recursive: true, force: true }) } }
}
/** Runs the setup. Its new files stay out of the work; if it changes tracked ones, that is a problem. */
async function prepare(c, dir, exec) {
  const wt = path.join(dir, "repo"), g = inside(dir), own = tryGit(wt, "config", "--path", "--get", "core.excludesFile") || path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "git/ignore")
  fs.writeFileSync(path.join(dir, "ignore"), fs.existsSync(own) ? fs.readFileSync(own) : "")
  if (!c.setup) return ""
  const before = g("status", "--porcelain", "-uno"), s = await exec(c.setup)
  if (s.code) return `the setup failed.\n${s.out.slice(-1500)}`
  if (g("status", "--porcelain", "-uno") !== before) return `the setup changes files that are in git: ${g("diff", "--name-only")}. Use one that does not, such as npm ci.`
  if (!before) fs.appendFileSync(path.join(dir, "ignore"), "\n" + g("ls-files", "--others", "--exclude-standard", "--directory").split("\n").filter(Boolean).map((f) => "/" + f.replace(/[\\*?[\]]/g, "\\$&")).join("\n") + "\n")
  return ""
}
const rows = (dir) => { try { return fs.readFileSync(path.join(dir, "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) } catch { return [] } }

const EDITORS = new Set(["write", "edit", "patch"])
/** Where a path really ends, links included. The last parts may not exist yet. */
function real(from, p) {
  let cur = path.resolve(from, p); const rest = []
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest) } catch (e) {
      if (e.code !== "ENOENT" || fs.lstatSync(cur, { throwIfNoEntry: false })) throw new Error(`${p} is a broken link`)
      rest.unshift(path.basename(cur)); cur = path.dirname(cur)
    }
  }
}
/** Does a command name this folder, also through a link to it? */
const namesFolder = (command, root) => command.includes(root) || (command.match(/\/[^\s"'`;|&()<>$*]+/g) ?? []).some((p) => { try { return (real("/", p) + path.sep).startsWith(fs.realpathSync(root) + path.sep) } catch { return false } })
/** Git refuses to push to a server, however the command is written. Pushing to a folder on this computer still works, because tests do it. */
const NO_PUSH = [["", "conuco-refuses-to-push:"], ["/", "/"], ["./", "./"], ["../", "../"], ["file://", "file://"]]

/** Runs a check and puts the files back: what a check writes is not part of the work. */
const checker = (dir, exec) => async (x) => {
  const g = inside(dir); adopt(path.join(dir, "repo"), g); g("add", "-A"); const tree = g("write-tree")
  try { return await exec(x) } finally { g("read-tree", "--reset", "-u", tree); g("clean", "-ffdq") }
}

export default {
  id: "conuco",
  async setup(ctx) {
    // OpenCode adds the user's own skills after these, so one of theirs with the same name wins.
    const sources = JSON.parse(fs.readFileSync(path.join(VENDOR, "sources.json"), "utf8"))
    const packs = [{ dir: SKILLS }, ...Object.entries(sources).map(([name, s]) => ({ dir: path.join(VENDOR, name), quiet: s.quiet }))]
    const skills = packs.flatMap(({ dir, quiet }) => fs.readdirSync(dir).filter((id) => fs.existsSync(path.join(dir, id, "SKILL.md"))).map((id) => {
      const file = path.join(dir, id, "SKILL.md"), f = front(fs.readFileSync(file, "utf8"))
      return { id, name: f.get("name") ?? id, description: f.get("description"), path: file, content: f.body, ...((quiet || f.get("disable-model-invocation") === "true") && { autoinvoke: false }) }
    }))
    await ctx.skill.transform((editor) => { for (const s of skills) editor.add({ ...s }) })

    const rules = fs.readFileSync(path.join(AGENTS, "_rules.md"), "utf8"), readers = new Set(), helpers = new Set()
    const roles = fs.readdirSync(AGENTS).filter((f) => !f.startsWith("_")).map((f) => ({ role: f.slice(0, -3), ...front(fs.readFileSync(path.join(AGENTS, f), "utf8")) }))
    const byID = new Map(roles.map((r) => [r.get("name") ?? `conuco-${r.role}`, r]))
    for (const [id, { get }] of byID) { helpers.add(id); if (get("files") === "read") readers.add(id) }
    // OpenCode applies the user's own config after this, so their models and their denies win.
    await ctx.agent.transform((editor) => {
      for (const [id, { role, get, body }] of byID) editor.update(id, (a) => {
        Object.assign(a, { description: get("description"), mode: "subagent", system: `${body}\n\n${rules}`, ...(ctx.options[role] && { model: model(ctx.options[role]) }) })
        for (const action of ["question", "subagent", "ralph_start", ...(get("files") === "read" ? ["edit"] : [])]) a.permissions.push({ action, resource: "*", effect: "deny" })
      })
    })

    // Nobody is there to answer inside a loop: what would ask is refused, and the agent finds another way.
    await ctx.permission.hook("evaluate", (e) => {
      if (e.effect === "ask" && shared.sessions.has(e.sessionID)) { e.effect = "deny"; e.message = "Nobody is watching this session, so this is refused. Find another way or end with BLOCKED." }
    })
    // A command left in the background would end the round before its result is known.
    await ctx.tool.hook("execute.before", async (e) => {
      // Said here too, because a user who allows everything would undo the rules above.
      if (readers.has(e.agent) && EDITORS.has(e.tool)) throw new Error("Permission denied: this role reads and runs, but does not change files")
      if (helpers.has(e.agent) && e.tool === "ralph_start") throw new Error("Permission denied: a helper does not start loops")
      if (helpers.has(e.agent) && e.tool === "shell" && /\bgit\b[^;&|\n]*\bpush\b|\bgh\s+(pr\s+(create|merge|comment|review|close)|issue\s+(create|comment|close)|release)\b/.test(e.input?.command ?? "")) throw new Error("Permission denied: a helper does not publish. Report it, and the agent that called you decides")
      if ((helpers.has(e.agent) || shared.sessions.has(e.sessionID)) && e.tool === "skill" && TALK.has(e.input?.id)) throw new Error(`Permission denied: ${e.input.id} needs a person, and nobody is here to answer. Work from your brief`)
      // A difficult case, marked by the caller, gets the stronger model or effort that the user set for that role.
      const hard = e.tool === "subagent" && !e.input?.model && !e.input?.sessionID && /^\s*\[hard\]/i.test(e.input?.prompt ?? "") && ctx.options[`${byID.get(e.input.agent)?.role}-hard`]
      if (hard) e.input = { ...e.input, model: hard }
      const wt = shared.sessions.get(e.sessionID)
      if (!wt && e.tool === "shell") { let id = e.sessionID; for (let p; (p = await parent(id));) id = p; const why = publish(id, e.input?.command ?? "", e.input?.workdir ? path.resolve(ctx.location.directory, e.input.workdir) : ctx.location.directory); if (why) throw new Error(why) }
      if (!wt) return
      if (e.tool === "shell") e.input = { ...e.input, background: false, timeout: 600_000 }
      if (!EDITORS.has(e.tool)) return
      // OpenCode compares the text of a path, so a link inside the copy could lead out of it.
      const patch = e.input?.patchText ?? e.input?.patch, home = fs.realpathSync(wt)
      const paths = [e.input?.path, e.input?.filePath, ...(typeof patch === "string" ? [...patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)].map((m) => m[1].trim()) : [])]
      for (const p of paths) if (typeof p === "string" && !real(wt, p).startsWith(home + path.sep)) throw new Error(`Permission denied: ${p} is outside the loop's copy of the repo`)
    })
    await ctx.shell.hook("create.before", (e) => {
      if (![...shared.sessions.values()].some((wt) => e.cwd === wt || e.cwd.startsWith(wt + path.sep))) return
      e.env.GIT_CONFIG_COUNT = String(NO_PUSH.length)
      NO_PUSH.forEach(([from, to], i) => { e.env[`GIT_CONFIG_KEY_${i}`] = `url.${to}.pushInsteadOf`; e.env[`GIT_CONFIG_VALUE_${i}`] = from })
    })

    // The Quality Bar. A loop runs its own checks, and what a helper changes is checked with the session that called it.
    const checks = new Map(), parents = new Map()
    const parent = async (id) => { if (!parents.has(id)) parents.set(id, (await ctx.session.get({ sessionID: id })).parentID ?? null); return parents.get(id) }
    const applies = async (id) => !shared.sessions.has(id) && !(await parent(id))
    await ctx.session.hook("experimental.step", async (e) => {
      if (e.first && await applies(e.sessionID)) try { begin(e.sessionID, ctx.location.directory) } catch (x) { console.error("conuco:", x) } // never stands in the way of the user's message
    })
    await ctx.session.hook("experimental.idle", async (e) => {
      if (e.background.some((b) => b.kind === "subagent") || !(await applies(e.sessionID))) return
      const last = (await ctx.session.context({ sessionID: e.sessionID })).findLast((m) => m.type === "assistant"), hold = {}
      checks.set(e.sessionID, hold)
      let r; try { r = await stop(e.sessionID, (last?.content ?? []).filter((x) => x.type === "text").map((x) => x.text).join("\n"), hold) }
      catch (x) { r = { say: `Not proved: Conuco could not check this. ${String(x?.stderr || x?.message || x).slice(0, 300)}` } }
      finally { checks.delete(e.sessionID) }
      if (hold.stopped || !r) return
      if (r.back) return void (await ctx.session.synthetic({ sessionID: e.sessionID, text: r.back, description: "Conuco: the repo's check fails, back to work" }))
      // An error is the only thing OpenCode shows here without asking the model again. It marks the turn as failed, which is right only if the work is not proved.
      if (r.mild) return void setTimeout(() => say(e.sessionID, r.say).catch(() => {}), 200)
      throw new Error(r.say)
    })
    // An interruption does not reach the hook: without this, a check that fails later would wake a session the user stopped.
    void (async () => { for await (const e of ctx.event.subscribe({ types: ["session.execution.interrupted"] })) { const h = checks.get(e.data.sessionID); if (h) { h.stopped = true; h.kill?.() } } })().catch(() => {})

    // The screen shows only the description, so the news goes there.
    const say = (sessionID, text) => ctx.session.synthetic({ sessionID, text, description: text.replaceAll("\n", " · ").slice(0, 400), resume: false })
    const mine = () => [...shared.loops.values()].filter((l) => l.project === ctx.location.project.id)
    const root = () => tryGit(ctx.location.directory, "rev-parse", "--show-toplevel")
    /** Loops cut off by a restart: they have a contract but no ending. */
    const cut = () => {
      const here = root(); if (!here || !fs.existsSync(STATE)) return []
      return fs.readdirSync(STATE).filter((id) => !shared.loops.has(id)).flatMap((id) => {
        try { const c = JSON.parse(fs.readFileSync(path.join(STATE, id, "contract.json"), "utf8")), last = rows(path.join(STATE, id)).at(-1); return c.root === here && (last?.event !== "result" || last.status === "crashed") ? [{ id, goal: c.goal }] : [] } catch { return [] }
      })
    }

    const ask = (skill, text) => ({ sessionID, prompt, delivery }) => ctx.session.prompt({ ...prompt, sessionID, delivery, skills: [...(prompt.skills ?? []), { id: skill }], text: text(prompt.text.trim()) })
    await ctx.command.transform((editor) => {
      // OpenCode does not list skills under "/". A command of the user with the same name is added later and wins.
      for (const s of skills) if (!["conuco", "catch-up"].includes(s.id)) editor.add({ name: s.id, description: s.description, execute: ask(s.id, (t) => t || `Use the ${s.id} skill.`) })
      editor.add({ name: "conuco", description: "Hand over a goal: Conuco picks the way to work and proves the result", execute: ask("conuco", (t) => `Work on this the Conuco way: ${t || "ask me for the goal in one line"}`) })
      editor.add({ name: "catch-up", description: "What changed while you were away and what waits for you", execute: ask("catch-up", (t) => `Catch me up. ${t}`) })
      editor.add({
        name: "ralph", description: "Loop until a program says the goal is done. Also: /ralph status, /ralph stop",
        execute: async (call) => {
          const word = call.prompt.text.trim().toLowerCase()
          if (word === "stop") {
            const l = mine(); for (const x of l) { x.stop = true; x.hold.kill?.(); if (x.session) await ctx.session.interrupt({ sessionID: x.session }).catch(() => {}) }
            return void (await say(call.sessionID, l.length ? `Stopping ${l.length} loop(s). The work so far stays on its branch.` : "No loop is running."))
          }
          if (word === "" || word === "status") {
            const lines = [...mine().map((l) => `${l.last} (${l.branch})`), ...cut().map((l) => `Cut off by a restart: ${l.goal.slice(0, 80)}. Continue with: /ralph resume ${l.id}`)]
            return void (await say(call.sessionID, lines.join("\n") || "No loop is running. Start one with /ralph <goal>"))
          }
          await ask("conuco", (t) => `Run this as a loop, following playbooks/loop.md of the conuco skill: ${t}`)(call)
        },
      })
    })

    const object = (properties, required) => ({ type: "object", properties, required, additionalProperties: false })
    const str = (description) => ({ type: "string", description })
    await ctx.tool.transform((editor) => editor.add({
      name: "ralph_start",
      description: "Start a background loop on its own branch: a fresh agent per round works on one step, a program runs every check, and a reviewer tries to break the result. Returns at once; a message arrives when it ends. Never merges, and git refuses to push to a server from it. Refuses steps whose check already passes.",
      options: { codemode: false },
      input: object({
        goal: str("What must be true for the user at the end, in plain words. The reviewer judges against this text"),
        steps: { type: "array", maxItems: 15, description: "Riskiest first. Each small enough for one round. With resume, [] adds none", items: object({ title: str("The result, not the task"), check: str("Shell command run from the root of the loop's own copy of the repo, so use relative paths. Must fail now and exit 0 when the step is really done. It must test behavior, not that a file exists"), brief: str("The ticket: what to build, decisions already made, what not to do. Or the absolute path of its file. Only the agent on this step gets it"), after: { type: "array", items: { type: "string" }, description: "Titles of earlier steps it cannot start without. If one of them is set aside, so is this one" }, skills: { type: "array", items: { type: "string" }, description: `Skills its agent loads first. Default: ${USUAL.join(", ")}. [] for none` } }, ["title", "check"]) },
        check: str("The repo's own checks, such as `npm test`. Must pass now"),
        setup: str("Prepares a new copy of the repo: `npm ci`, or copying a needed .env. Runs again before the review"),
        rounds: { type: "integer", minimum: 1, maximum: LIMITS.maxRounds, description: `Default ${LIMITS.rounds}` },
        minutes: { type: "integer", minimum: 1, maximum: LIMITS.maxMinutes, description: `Default ${LIMITS.minutes}` },
        resume: str("Id of an earlier loop. Works on its branch, with the goal and limits given now. New steps are added to the saved ones; one with the same title replaces it. Also for follow-ups to a finished loop"),
      }, ["goal", "steps"]),
      execute: async (input, call) => {
        const no = (why) => ({ content: `Refused: ${why}` })
        if (shared.sessions.has(call.sessionID)) return no("a loop cannot start another loop.")
        const top = root()
        if (!top || !tryGit(top, "rev-parse", "HEAD")) return no("this folder is not a git repo with at least one commit.")
        if (!tryGit(top, "var", "GIT_AUTHOR_IDENT") || !tryGit(top, "var", "GIT_COMMITTER_IDENT")) return no("git does not know who the user is, so the work could not be saved. Ask the user for the name and email to put on commits, then run: git config user.name ... and git config user.email ...")
        const id = input.resume ? path.basename(input.resume) : `${new Date().toISOString().slice(2, 10).replaceAll("-", "")}-${crypto.randomBytes(2).toString("hex")}`
        const dir = path.join(STATE, id), wt = path.join(dir, "repo"), saved = path.join(dir, "contract.json"), notes = []
        if (shared.loops.has(id)) return no(`${id} is already running.`)
        let c
        if (input.resume) {
          if (!fs.existsSync(saved)) return no(`there is no loop ${id}.`)
          const old = JSON.parse(fs.readFileSync(saved, "utf8"))
          if (!tryGit(old.root, "rev-parse", "--verify", `refs/heads/${old.branch}`)) return no(`its branch ${old.branch} is gone.`)
          c = { ...old, ...input, steps: [...old.steps.filter((o) => !input.steps.some((n) => n.title === o.title)), ...input.steps] }
        } else {
          const slug = input.goal.toLowerCase().replace(/[^a-z0-9]+/g, "-").split("-").filter(Boolean).slice(0, 5).join("-") || "goal"
          c = { ...input, branch: `ralph/${slug}-${id.slice(-4)}`, base: git(top, "rev-parse", "HEAD"), root: top }
          if (git(top, "status", "--porcelain")) notes.push("The user's folder has uncommitted changes. They are not part of the loop.")
        }
        const abroad = [...c.steps.map((s) => s.check), c.check ?? ""].find((x) => namesFolder(x, c.root))
        if (abroad) return no(`this check names the user's folder, so it would not test the loop's copy. Use relative paths: ${abroad}`)
        fs.mkdirSync(dir, { recursive: true })
        const had = fs.existsSync(wt) // a copy left by a restart holds unfinished work: a refusal must not remove it
        const undo = () => { if (had) return; tryGit(c.root, "worktree", "remove", "--force", wt); if (!input.resume) { tryGit(c.root, "branch", "-D", c.branch); fs.rmSync(dir, { recursive: true, force: true }) } }
        try { if (!had) { git(c.root, "worktree", "prune"); git(c.root, "worktree", "add", "-q", ...(input.resume ? [wt, c.branch] : ["-b", c.branch, wt, c.base])) } }
        catch (e) { undo(); return no(`git could not make the loop's copy: ${String(e.stderr || e.message).slice(0, 300)}`) }
        // The limits work only where this plugin is loaded. Asking for an agent makes OpenCode load a folder (2.6.7), though that first answer is an error.
        const spot = fs.realpathSync(wt)
        await ctx.agent.get({ agentID: "build", location: { directory: wt } }).catch(() => {})
        for (let i = 0; i < 60 && !shared.active.has(spot); i++) await new Promise((r) => setTimeout(r, 250))
        if (!shared.active.has(spot)) { undo(); return no("Conuco is not active in the loop's copy of the repo, so its limits would not be either. It is probably turned on in a file of this project that is not in git. Tell the user to install it for all projects with `opencode plugin add github:Burocracia-Cero/b0-conuco`, or to commit that file.") }
        const known = new Set((await shared.active.get(spot).skill.list()).data.map((s) => s.id))
        c.steps = c.steps.map((s) => ({ ...s, skills: s.skills ?? USUAL.filter((id) => known.has(id)) }))
        for (const s of c.steps) for (const id of s.skills) {
          const why = !known.has(id) ? "is not installed" : TALK.has(id) ? "needs a person, and nobody is there in a loop" : ""
          if (why) { undo(); return no(`"${s.title}" asks for the skill ${id}, which ${why}.`) }
        }
        const wrong = await prepare(c, dir, (x) => run(x, wt)); if (wrong) { undo(); return no(wrong) }
        const { bad, why } = await preflight(c, { run: checker(dir, (x) => run(x, wt)) })
        if (bad.length) { undo(); return no(`fix this and call again:\n- ${bad.join("\n- ")}`) }
        fs.writeFileSync(saved, JSON.stringify(c, null, 2))
        const loop = { id, branch: c.branch, project: ctx.location.project.id, last: "starting", stop: false, session: null, hold: {} }
        shared.loops.set(id, loop)
        const parent = await ctx.session.get({ sessionID: call.sessionID })
        void drive(c, loop, { dir, wt, parent, saved }).catch((e) => ({ status: "crashed", why: String(e?.stack ?? e).slice(0, 600) })).then(async (r) => {
          shared.loops.delete(id)
          // The branch keeps everything, so the copy goes and the user can open the branch.
          if (r.status !== "crashed") tryGit(c.root, "worktree", "remove", "--force", wt)
          fs.appendFileSync(path.join(dir, "ledger.jsonl"), JSON.stringify({ ts: new Date().toISOString(), event: "result", status: r.status, why: r.why }) + "\n")
          await ctx.session.synthetic({ sessionID: call.sessionID, description: `Loop ${r.status}: ${c.goal.slice(0, 80)}`, text: report(c, id, dir, r) })
        }).catch((e) => console.error("conuco:", e))
        return { content: [`Loop ${id} is running in the background on branch ${c.branch}.`, ...notes, "Read why each check fails now. If one fails for another reason than the missing work, use /ralph stop and start again:", ...why.map((x) => `- ${x}`), "A message arrives here when it ends. Do not wait or check on it. Tell the user in one line what will count as done."].join("\n") }
      },
    }))

    shared.active.set(fs.realpathSync(ctx.location.directory), ctx) // last: from here on, its limits work in this folder

    async function drive(c, loop, { dir, wt, parent, saved }) {
      const g = inside(dir)
      let good = g("rev-parse", c.branch) // the last commit this loop accepted
      const log = (event, data = {}) => {
        fs.appendFileSync(path.join(dir, "ledger.jsonl"), JSON.stringify({ ts: new Date().toISOString(), event, ...data }) + "\n")
        if (event === "checked") loop.last = data.next ? `${data.passed} of ${data.of} checks pass. Working on: ${data.next}` : "All checks pass. Under review"
        if (event === "provider-error") loop.last = `Waiting for the ${data.role} model: ${data.why}`
      }
      const here = (x) => run(x, wt, 600_000, loop.hold)
      const check = checker(dir, here)
      const discard = () => { g("update-ref", `refs/heads/${c.branch}`, good); g("checkout", "-q", "-f", c.branch); g("reset", "-q", "--hard", good); g("clean", "-ffdq") }
      const commit = (m) => {
        g("symbolic-ref", "HEAD", `refs/heads/${c.branch}`) // an agent may have switched branch: keep its files, not its place
        g("update-ref", `refs/heads/${c.branch}`, good) // it may also have moved or deleted the branch: this commit goes on top of the last good one
        adopt(wt, g); g("add", "-A")
        const any = g("status", "--porcelain") !== ""
        if (any) g("commit", "-q", "--no-verify", "-m", m)
        good = g("rev-parse", "HEAD"); return any
      }
      const result = await ralph(c, {
        log, commit, discard, now: Date.now, run: check, stopped: () => loop.stop,
        sleep: async (ms) => { for (const end = Date.now() + ms; Date.now() < end && !loop.stop;) await new Promise((r) => setTimeout(r, 1000)) },
        fresh: async () => { discard(); g("clean", "-ffdxq"); const wrong = await prepare(c, dir, here); return { code: wrong ? 1 : 0, out: wrong } },
        save: (steps) => fs.writeFileSync(saved, JSON.stringify({ ...c, steps: steps.map(({ tries, parked, ...s }) => s) }, null, 2)),
        runAtBase: async (x) => { discard(); g("checkout", "-q", "--detach", c.base); try { return await here(x) } finally { discard() } },
        diff: () => {
          const text = git(wt, "diff", c.base, "HEAD", "--", ".", ...LOCKS), max = 60_000
          return `Files changed since ${c.base.slice(0, 12)}:\n${git(wt, "diff", "--stat=160", c.base, "HEAD").slice(-6000)}\n\n${text.length > max ? `The diff is too long and is CUT below. Read the rest with: git diff ${c.base.slice(0, 12)} HEAD -- <file>\n` : ""}Diff, without lock files:\n${text.slice(0, max)}`
        },
        changedTests: () => git(wt, "diff", "--name-status", c.base).split("\n").filter((l) => /^[MDR]/.test(l)).map((l) => l.split("\t")[1]).filter((f) => TESTS.test(f)),
        agent: async (role, text, left) => {
          const pick = ctx.options[role] ? model(ctx.options[role]) : parent.model // undefined: OpenCode's default
          // A short list of tools. The wildcard also removes Code Mode, helpers, questions and ralph_start.
          const allow = ["read", "glob", "grep", "shell", "skill", "webfetch", "websearch", "external_directory", ...(role === "worker" ? ["edit"] : [])]
          const permissions = [["*", "*", "deny"], ...allow.map((a) => [a, "*", "allow"]), ["edit", "/*", "deny"], ["shell", "*git*push*", "deny"], ["shell", "*git*stash*", "deny"], ["shell", "gh *", "deny"]].map(([action, resource, effect]) => ({ action, resource, effect }))
          // Session rules win over the user's, so what the user forbids is said again at the end.
          const theirs = (await ctx.agent.get({ agentID: "build" })).data.permissions.filter((p) => p.effect === "deny")
          permissions.push(...theirs)
          let s, late = false, timer
          try {
            // No parentID: a child session ignores `location` and would work in the user's own folder (OpenCode 2.6.7).
            s = await ctx.session.create({ title: `Ralph ${role}: ${loop.last}`.slice(0, 90), agent: "build", model: pick, location: { directory: wt }, permissions })
            if (fs.realpathSync(s.location.directory) !== fs.realpathSync(wt)) throw new Error(`the session opened in ${s.location.directory} instead of the loop's folder`)
            shared.sessions.set(s.id, wt); loop.session = s.id
            await ctx.session.prompt({ sessionID: s.id, text })
            timer = setTimeout(() => { late = true; ctx.session.interrupt({ sessionID: s.id }).catch(() => {}) }, Math.min(left, 45 * 60_000))
            await ctx.session.wait({ sessionID: s.id })
            const info = await ctx.session.get({ sessionID: s.id })
            const last = (await ctx.session.context({ sessionID: s.id })).filter((m) => m.type === "assistant").at(-1)
            log("session", { role, session: s.id, model: last ? `${last.model.providerID}/${last.model.id}` : null, outcome: info.outcome, cost: info.cost, tokens: info.tokens })
            if (info.outcome === "interrupted" && !late) { loop.stop = true; return "" } // the user pressed stop in that session
            if (!late && (!last || last.error || info.outcome === "failed")) {
              const e = last?.error, what = `${e?.type ?? ""} ${e?.message ?? "the model gave no answer"}`.trim()
              throw new ProviderError(what, e?.status === 401 || e?.status === 403 || (FATAL.test(what) && !RETRY.test(what)))
            }
            return (last?.content ?? []).filter((x) => x.type === "text").map((x) => x.text).join("\n")
          } finally {
            clearTimeout(timer); loop.session = null
            if (s) { await ctx.session.update({ sessionID: s.id, archived: true }).catch(() => {}); shared.sessions.delete(s.id) }
          }
        },
      })
      if (result.status === "done") {
        discard()
        if (!g("diff", "--name-only", c.base, "HEAD")) Object.assign(result, { status: "needs-you", why: "every check passes but no file changed, so something outside the repo made them pass" })
      }
      else if (commit("wip: unfinished, checks fail")) result.wip = true
      return result
    }

    const report = (c, id, dir, r) => `The loop you started has ended. Status: ${r.status}${r.why ? ` (${r.why})` : ""}. Rounds: ${r.round ?? "?"}. Reviews: ${r.reviews ?? "?"}.
Goal: ${c.goal}
Branch: ${c.branch}, from ${c.base.slice(0, 12)}. Not merged, not pushed.
Commits:
${tryGit(c.root, "log", "--oneline", `${c.base}..${c.branch}`) || "(none)"}
${r.wip ? "The last commit is unfinished work.\n" : ""}${r.changedTests?.length ? `Existing tests were changed: ${r.changedTests.join(", ")}\n` : ""}${r.unproved?.length ? `The reviewer also claimed this, with a command that fails, but did not tie it to the goal. Judge each one:\n${r.unproved.map((f) => `- ${f.title}: ${f.command}`).join("\n")}\n` : ""}${r.status === "crashed" ? `Uncommitted work, if any, is in ${path.join(dir, "repo")}\n` : ""}Ledger: ${path.join(dir, "ledger.jsonl")}
To continue or follow up on this branch: ralph_start with resume "${id}".
Follow playbooks/loop.md of the conuco skill from step 8 to its end.`
  },
}

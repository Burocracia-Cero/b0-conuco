// Conuco for Claude Code: what its hooks run. A crash must be seen, because Claude Code would let the turn end in silence.
import { begin, publish, stop } from "../bar.js"

const hold = {}
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => { hold.stopped = true; hold.kill?.(); process.exit(0) })
const say = (o) => o && process.stdout.write(JSON.stringify(o))
try {
  let text = ""; for await (const d of process.stdin) text += d
  const e = JSON.parse(text)
  if (e.hook_event_name === "UserPromptSubmit") begin(e.session_id, e.cwd)
  else if (e.hook_event_name === "PreToolUse") { const why = publish(e.session_id, e.tool_input?.command ?? "", e.cwd); say(why && { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: why } }) }
  // A subagent still at work wakes this session when it ends, and this runs again. A shell may be a server that never ends.
  else if (e.hook_event_name === "Stop" && !e.background_tasks?.some((t) => /agent|teammate|workflow/i.test(t.type))) {
    const r = await stop(e.session_id, e.last_assistant_message, hold)
    say(r?.back ? { decision: "block", reason: r.back } : r?.say && { systemMessage: r.say })
  }
} catch (e) { say({ systemMessage: `Not proved: Conuco could not check this. ${String(e?.stderr || e?.message || e).slice(0, 300)}` }) }

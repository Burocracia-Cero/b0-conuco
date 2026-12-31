// An OpenAI-compatible model that follows a script. `answer(messages, tools)` returns a string or [tool, input].
import http from "node:http"
export function fakeModel(answer) {
  const server = http.createServer((req, res) => {
    let body = ""; req.on("data", (d) => (body += d)); req.on("end", () => {
      const j = JSON.parse(body || "{}"), text = (m) => (typeof m.content === "string" ? m.content : (m.content ?? []).map((p) => p.text ?? "").join("\n"))
      const messages = (j.messages ?? []).map((m) => ({ role: m.role, text: text(m) }))
      const a = (j.tools ?? []).length ? answer(messages, j.tools.map((t) => t.function.name), j.model) : "a title"
      if (a?.status) return res.writeHead(a.status, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "scripted failure" } }))
      res.writeHead(200, { "content-type": "text/event-stream" })
      const send = (o) => res.write(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "m", ...o })}\n\n`)
      const delta = Array.isArray(a) ? { role: "assistant", tool_calls: [{ index: 0, id: `c${messages.length}`, type: "function", function: { name: a[0], arguments: JSON.stringify(a[1]) } }] } : { role: "assistant", content: a }
      send({ choices: [{ index: 0, delta }] })
      send({ choices: [{ index: 0, delta: {}, finish_reason: Array.isArray(a) ? "tool_calls" : "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })
      res.end("data: [DONE]\n\n")
    })
  })
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}/v1`, close: () => { server.closeAllConnections(); server.close() } })))
}

/** The same, speaking to Claude Code: the Anthropic Messages API, streamed. */
export function fakeClaude(answer) {
  const server = http.createServer((req, res) => {
    let body = ""; req.on("data", (d) => (body += d)); req.on("end", () => {
      if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) return res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":1}')
      const j = JSON.parse(body), messages = j.messages.flatMap((m) => (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content).map((c) => ({ role: c.type === "tool_result" ? "tool" : m.role, text: c.text ?? (typeof c.content === "string" ? c.content : (c.content ?? []).map((x) => x.text ?? "").join("\n")) })))
      const a = (j.tools ?? []).length ? answer(messages, j.tools.map((t) => t.name), j.model) : "a title", tool = Array.isArray(a)
      const block = tool ? { type: "tool_use", id: `t${messages.length}`, name: a[0], input: {} } : { type: "text", text: "" }
      if (!j.stream) return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: "x", type: "message", role: "assistant", model: j.model, content: [tool ? { ...block, input: a[1] } : { type: "text", text: a }], stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }))
      res.writeHead(200, { "content-type": "text/event-stream" })
      const send = (type, o) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`)
      send("message_start", { message: { id: `m${messages.length}`, type: "message", role: "assistant", model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } })
      send("content_block_start", { index: 0, content_block: block })
      send("content_block_delta", { index: 0, delta: tool ? { type: "input_json_delta", partial_json: JSON.stringify(a[1]) } : { type: "text_delta", text: a } })
      send("content_block_stop", { index: 0 })
      send("message_delta", { delta: { stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } })
      send("message_stop", {}); res.end()
    })
  })
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close() } })))
}

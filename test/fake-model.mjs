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

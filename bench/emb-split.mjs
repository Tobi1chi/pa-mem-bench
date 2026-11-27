// OpenAI-compatible /embeddings adapter: Bailian text-embedding-v4 accepts at most 10 inputs per
// request, dsh-prime-memory re-embeds in fixed chunks of 16. Split, forward in parallel, merge.
// Usage: EMB_PORT=18899 node emb-split.mjs
import { createServer } from 'node:http'

const port = Number(process.env.EMB_PORT ?? 18899)
const upstream = 'https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings'
const MAX = 10

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  let body
  try { body = JSON.parse(Buffer.concat(chunks).toString()) } catch { res.writeHead(400); res.end('bad json'); return }
  const inputs = Array.isArray(body.input) ? body.input : [body.input]
  // EMB_API_KEY (set outside the sandbox) replaces the dummy key a sandboxed client sends.
  const auth = process.env.EMB_API_KEY ? `Bearer ${process.env.EMB_API_KEY}` : (req.headers.authorization ?? '')
  const headers = { 'content-type': 'application/json', authorization: auth }
  const parts = []
  for (let i = 0; i < inputs.length; i += MAX) parts.push(inputs.slice(i, i + MAX))
  try {
    const results = await Promise.all(parts.map(async (part) => {
      const r = await fetch(upstream, { method: 'POST', headers, body: JSON.stringify({ ...body, input: part }) })
      const j = await r.json()
      if (!r.ok) throw Object.assign(new Error(JSON.stringify(j)), { status: r.status })
      return j
    }))
    const data = []
    let prompt = 0, total = 0
    results.forEach((j, k) => {
      for (const d of j.data) data.push({ ...d, index: d.index + k * MAX })
      prompt += j.usage?.prompt_tokens ?? 0
      total += j.usage?.total_tokens ?? 0
    })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ object: 'list', data, model: body.model, usage: { prompt_tokens: prompt, total_tokens: total } }))
  } catch (err) {
    res.writeHead(err.status ?? 502, { 'content-type': 'application/json' })
    res.end(String(err.message))
  }
}).listen(port, '127.0.0.1', () => console.log(`emb-split :${port}`))

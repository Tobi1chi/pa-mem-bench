// Local relay for Bailian (DashScope) calls made from inside the sandbox. The sandboxed plugin
// holds a dummy key; this relay replaces the Authorization header with the real BAILIAN_API_KEY
// (read from its own environment) and forwards the path unchanged. Per-request timing is logged
// to <RELAY_LOG_DIR>/<case>.jsonl (case set via POST /_case {"id": ...}); keys are never logged.
// Usage: RELAY_PORT=18898 RELAY_LOG_DIR=... BAILIAN_API_KEY=... node bailian-relay.mjs
import { createServer } from 'node:http'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const port = Number(process.env.RELAY_PORT ?? 18898)
const logDir = process.env.RELAY_LOG_DIR ?? './relay-logs'
const key = process.env.BAILIAN_API_KEY
if (!key) throw new Error('BAILIAN_API_KEY missing')
mkdirSync(logDir, { recursive: true })
let current = 'boot'

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks)
  if (req.url === '/_case' && req.method === 'POST') {
    current = JSON.parse(body.toString()).id
    res.end('ok')
    return
  }
  const t0 = Date.now()
  let up
  try {
    up = await fetch(`https://dashscope.aliyuncs.com${req.url}`, {
      method: req.method,
      headers: { 'content-type': req.headers['content-type'] ?? 'application/json', authorization: `Bearer ${key}` },
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
    })
  } catch (err) {
    res.writeHead(502); res.end(String(err))
    return
  }
  const buf = Buffer.from(await up.arrayBuffer())
  res.writeHead(up.status, { 'content-type': up.headers.get('content-type') ?? 'application/json' })
  res.end(buf)
  let n
  try { const j = JSON.parse(body.toString()); n = Array.isArray(j.input) ? j.input.length : (j.documents?.length ?? undefined) } catch {}
  appendFileSync(join(logDir, `${current}.jsonl`), JSON.stringify({ t0, ms: Date.now() - t0, path: req.url, status: up.status, n }) + '\n')
}).listen(port, '127.0.0.1', () => console.log(`bailian relay on ${port}`))

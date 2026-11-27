// Key-injecting OpenAI relay for sandboxed agents (they hold a dummy key). Forwards every request to api.openai.com
// with the real key, streams the reply back, and logs one line per request (model, status, usage from the final
// response event) under RELAY_LOG_DIR/<case>.jsonl; POST /_case {id} sets the case label, as proxy.mjs does.
// Usage: OPENAI_API_KEY=… RELAY_LOG_DIR=… NODE_USE_ENV_PROXY=1 node openai-relay.mjs <port>
import { appendFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'

const port = Number(process.argv[2] ?? 18995)
const logDir = process.env.RELAY_LOG_DIR ?? 'openai-relay-logs'
mkdirSync(logDir, { recursive: true })
const KEY = process.env.OPENAI_API_KEY
if (!KEY) throw new Error('OPENAI_API_KEY missing')
let caseId = 'none', n = 0
const hop = new Set(['host', 'connection', 'content-length', 'authorization', 'accept-encoding', 'transfer-encoding'])

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks)
  if (req.url === '/_case') {
    try { caseId = JSON.parse(body.toString()).id ?? 'none' } catch {}
    res.end('ok'); return
  }
  const t0 = Date.now(), id = n++
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !hop.has(k)))
  headers.authorization = `Bearer ${KEY}`
  let parsed
  try { parsed = JSON.parse(body.toString()) } catch {}
  try {
    const up = await fetch('https://api.openai.com' + req.url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body })
    res.writeHead(up.status, Object.fromEntries([...up.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k))))
    // SSE: take usage from the response.completed event (pi-ai's request-level effort is fixed at "medium"; the real
    // level rides in a configuration_update input item, logged as cfgEffort).
    let buf = '', usage, errTail = ''
    const dec = new TextDecoder()
    if (up.body) for await (const c of up.body) {
      res.write(c)
      const text = dec.decode(c, { stream: true })
      if (up.status >= 400) errTail = (errTail + text).slice(-2000)
      buf += text
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!line.startsWith('data:') || !line.includes('"usage"')) continue
        try { const ev = JSON.parse(line.slice(5)); usage = ev.response?.usage ?? ev.usage ?? usage } catch {}
      }
    }
    res.end()
    const cfgEffort = parsed?.input?.findLast?.((x) => x?.type === 'configuration_update')?.reasoning?.effort
    appendFileSync(join(logDir, `${caseId}.jsonl`), JSON.stringify({ n: id, t0, tEnd: Date.now(), url: req.url, status: up.status, model: parsed?.model, effort: parsed?.reasoning?.effort, cfgEffort, inputItems: parsed?.input?.length, usage, err: up.status >= 400 ? errTail.slice(0, 500) : undefined }) + '\n')
  } catch (error) {
    appendFileSync(join(logDir, `${caseId}.jsonl`), JSON.stringify({ n: id, t0, url: req.url, error: String(error).slice(0, 300) }) + '\n')
    if (!res.headersSent) res.writeHead(502)
    res.end(String(error))
  }
}).listen(port, '127.0.0.1', () => console.log(`openai relay on ${port}`))

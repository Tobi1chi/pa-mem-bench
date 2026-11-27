// Recording pass-through proxy between DSH and the DeepSeek Anthropic-protocol endpoint.
// Each LLM request is logged (request body, timings, usage) to <logDir>/<case>.jsonl, where
// <case> is set by the runner via POST /_case {"id": "..."}. The API key is forwarded from the
// incoming request headers and is never written to disk.
// Usage: PROXY_PORT=18801 PROXY_LOG_DIR=./logs/prime node proxy.mjs
import { createServer } from 'node:http'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const port = Number(process.env.PROXY_PORT ?? 18801)
const logDir = process.env.PROXY_LOG_DIR ?? './logs'
const upstream = new URL(process.env.PROXY_UPSTREAM ?? 'https://api.deepseek.com/anthropic')
mkdirSync(logDir, { recursive: true })
let current = 'boot'
let seq = 0

const REDACT = new Set(['authorization', 'x-api-key', 'cookie'])

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks)
  if (req.url === '/_case' && req.method === 'POST') {
    current = JSON.parse(body.toString()).id
    seq = 0
    res.end('ok')
    return
  }
  const t0 = Date.now()
  const n = seq++
  const target = new URL(upstream.pathname.replace(/\/$/, '') + req.url.replace(/^\/anthropic/, ''), upstream)
  const headers = {}
  for (const [k, v] of Object.entries(req.headers)) {
    if (['host', 'content-length', 'connection', 'accept-encoding'].includes(k)) continue
    headers[k] = v
  }
  // Sandboxed runs hold a dummy key; the proxy substitutes the real one from its own environment.
  if (process.env.PROXY_API_KEY) {
    headers['x-api-key'] = process.env.PROXY_API_KEY
    if (headers.authorization) headers.authorization = `Bearer ${process.env.PROXY_API_KEY}`
  }
  let parsed
  try { parsed = JSON.parse(body.toString()) } catch { parsed = undefined }
  let up
  try {
    up = await fetch(target, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body })
  } catch (err) {
    res.writeHead(502); res.end(String(err))
    appendFileSync(join(logDir, `${current}.jsonl`), JSON.stringify({ n, t0, error: String(err), url: req.url }) + '\n')
    return
  }
  const outHeaders = {}
  up.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) outHeaders[k] = v })
  res.writeHead(up.status, outHeaders)
  let tFirst = 0
  const outChunks = []
  if (up.body) {
    for await (const c of up.body) {
      if (!tFirst) tFirst = Date.now()
      outChunks.push(Buffer.from(c))
      res.write(c)
    }
  }
  res.end()
  const tEnd = Date.now()
  const text = Buffer.concat(outChunks).toString()
  // Pull usage and tool_use names out of the SSE stream (or a JSON body).
  const usage = {}
  const toolUses = []
  let answer = ''
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue
    try {
      const ev = JSON.parse(line.slice(5))
      const u = ev.message?.usage ?? ev.usage
      if (u) for (const [k, v] of Object.entries(u)) if (typeof v === 'number') usage[k] = Math.max(usage[k] ?? 0, v)
      if (ev.type === 'content_block_start' && ev.content_block?.type === 'tool_use') toolUses.push(ev.content_block.name)
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') answer += ev.delta.text
    } catch { /* non-JSON keepalive */ }
  }
  if (!text.startsWith('event') && !text.startsWith('data')) {
    try {
      const j = JSON.parse(text)
      Object.assign(usage, j.usage ?? {})
      for (const b of j.content ?? []) {
        if (b.type === 'tool_use') toolUses.push(b.name)
        if (b.type === 'text') answer += b.text
      }
    } catch { /* ignore */ }
  }
  const safeHeaders = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !REDACT.has(k)))
  appendFileSync(join(logDir, `${current}.jsonl`), JSON.stringify({
    n, t0, tFirst, tEnd, method: req.method, url: req.url, status: up.status, headers: safeHeaders,
    model: parsed?.model, system: parsed?.system, messages: parsed?.messages, tools: parsed?.tools?.map((t) => t.name),
    usage, toolUses, answer,
  }) + '\n')
}).listen(port, '127.0.0.1', () => console.log(`proxy :${port} -> ${upstream.href} log=${logDir}`))

// Nightly Dreaming for one scenario DB: read the day log written by the bundle, run the real
// two-stage Dreaming (Bailian chat via the local relay), clear staging, print a JSON summary.
// Usage: node dream.ts <dbDir>   (env: PA_BAILIAN_BASE, BAILIAN_API_KEY may be a dummy behind the relay;
//   PA_MEM_DIR picks another pa-memory copy, e.g. the pre-fix code for A/B replays)
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const memDir = resolve(import.meta.dirname, process.env.PA_MEM_DIR ?? '../pa-bundle/pa-memory')
const { PaMemory, createBailianChatLlm, createBailianEmbedder } = await import(pathToFileURL(join(memDir, 'index.ts')).href)

const dir = process.argv[2]!
const base = process.env.PA_BAILIAN_BASE?.replace(/\/$/, '')
const apiKey = process.env.BAILIAN_API_KEY ?? 'dummy'
const log = join(dir, 'day.jsonl')
const entries = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
// PA_EMBED_URL / PA_EMBED_MODEL / PA_EMBED_INSTRUCT / PA_CHAT_MODEL: same overrides as the bench plugin
// (local embedder, chat model); the embedder must match the one the plugin used for this store.
const mem = new PaMemory({
  dbPath: join(dir, 'mem.db'),
  embedder: process.env.PA_EMBED_URL
    ? createBailianEmbedder({ apiKey: 'local', model: process.env.PA_EMBED_MODEL ?? 'qwen3-embedding:0.6b-q8_0', endpoint: process.env.PA_EMBED_URL, queryInstruct: process.env.PA_EMBED_INSTRUCT || undefined })
    : createBailianEmbedder({ apiKey, model: 'text-embedding-v4', dimensions: 1024, endpoint: base && `${base}/compatible-mode/v1/embeddings` }),
})
const llm = createBailianChatLlm({ apiKey, endpoint: base && `${base}/compatible-mode/v1/chat/completions`, enableThinking: false, model: process.env.PA_CHAT_MODEL || undefined })
const t0 = Date.now()
const r = await mem.runDreaming(entries, llm, new Date(), { clearStaging: true, timeZone: process.env.TZ || 'Asia/Shanghai' })
const ms = Date.now() - t0
const invalidated = r.invalidatedFactIds.map((id: string) => ({ id, text: mem.getFact(id)?.text }))
console.log(JSON.stringify({
  status: r.status, error: r.error, ms, entries: entries.length, filtered: r.filteredEntries,
  newFacts: r.newFacts.map((f: any) => ({ id: f.id, text: f.text, kind: f.kind, trust: f.provenance.trust, expiresAt: f.expiresAt, entities: f.entities })),
  invalidated, rejected: r.rejectedInvalidations ?? null, digest: r.digest,
}))
mem.close()

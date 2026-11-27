// Load one persona's facts into a pa-memory SQLite file (same constructor as the plugin).
// Usage: node ingest-pa.ts <cases-100.json> <persona> <dbPath>
import { readFileSync, rmSync } from 'node:fs'
import { PaMemory, createBailianEmbedder } from '../pa-bundle/pa-memory/index.ts'

const [file, persona, dbPath] = process.argv.slice(2)
const doc = JSON.parse(readFileSync(file!, 'utf8'))
const facts = doc.personas?.[persona!] ?? doc.seedFacts
rmSync(dbPath!, { force: true })
const apiKey = process.env.BAILIAN_API_KEY!
const mem = new PaMemory({ dbPath: dbPath!, embedder: createBailianEmbedder({ apiKey, model: 'text-embedding-v4', dimensions: 1024 }) })
for (const f of facts) mem.addFact(f)
const n = await mem.syncEmbeddings()
console.log(`pa ${persona}: facts=${facts.length} embedded=${n}`)
mem.close()

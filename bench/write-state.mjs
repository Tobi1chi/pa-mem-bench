// End-of-scenario memory state for the write-path comparison, in the same shape replay/Dreaming states use
// ({scenario, phase:'dream', dream:{newFacts, invalidated}, db:{activeFacts}}) so judge-scen.mjs grades all
// systems with one rubric. "Dream" here just means "whatever the system wrote by itself after day 1".
// prime: L1 rows (retired = metadata carries dsh_superseded); mnemon: store insights (deleted_at) + runtime
// USER.md/MEMORY.md entries. Seed rows are matched to the S2 A-ids by their id in the untouched seed store.
// Usage: node write-state.mjs <prime|mnemon> <tag>
import { DatabaseSync } from 'node:sqlite'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './sandbox.mjs'

const [arm, tag] = process.argv.slice(2)
const data = JSON.parse(readFileSync(join(ROOT, 'bench', 'memory-dataset-scenarios-s2.json'), 'utf8'))
const aidByText = Object.fromEntries(data.seedFacts.map((f) => [f.text, f.id]))

function rows(dir) {
  if (arm === 'prime') {
    const db = new DatabaseSync(join(dir, 'memory.db'), { readOnly: true })
    try {
      return db.prepare('SELECT record_id AS id, content AS text, metadata_json AS meta FROM l1_records').all()
        .map((r) => ({ id: r.id, text: r.text, gone: String(r.meta ?? '').includes('"dsh_superseded"') }))
    } finally { db.close() }
  }
  const db = new DatabaseSync(join(dir, 'data', 'persona', 'mnemon.db'), { readOnly: true })
  let out
  try {
    out = db.prepare('SELECT id, content AS text, deleted_at FROM insights').all()
      .map((r) => ({ id: r.id, text: r.text, gone: r.deleted_at != null && r.deleted_at !== '' }))
  } finally { db.close() }
  const rt = join(dir, 'runtime', 'memories.json')
  if (existsSync(rt)) {
    for (const [i, e] of (JSON.parse(readFileSync(rt, 'utf8')).entries ?? []).entries()) {
      out.push({ id: `runtime-${e.target}-${i}`, text: e.content, gone: false })
    }
  }
  return out
}

const seed = new Map(rows(join(ROOT, 'data', `${arm}-s2`)).map((r) => [r.id, r]))
const lines = []
for (const s of data.scenarios) {
  const dir = join(ROOT, 'sbx-data', tag, arm, s.id)
  if (!existsSync(dir)) continue
  const now = rows(dir)
  const newFacts = [], invalidated = [], activeFacts = []
  for (const r of now) {
    const old = seed.get(r.id)
    const aid = old ? aidByText[old.text] : undefined
    if (old && (r.gone || r.text !== old.text)) invalidated.push({ id: aid ?? r.id, text: old.text })
    if (r.gone) continue
    if (!old || r.text !== old.text) newFacts.push({ text: r.text })
    activeFacts.push({ id: old && r.text === old.text ? (aid ?? r.id) : r.id, text: r.text })
  }
  for (const [id, old] of seed) if (!now.some((r) => r.id === id)) invalidated.push({ id: aidByText[old.text] ?? id, text: old.text })
  lines.push({ scenario: s.id, phase: 'dream', dream: { newFacts, invalidated }, db: { activeFacts } })
  console.log(`${arm} ${s.id}: new ${newFacts.length}, invalidated ${invalidated.map((x) => x.id).join(',') || '-'}`)
}
writeFileSync(join(ROOT, 'results', tag, `${arm}-state.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')

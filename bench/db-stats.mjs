// Counts + staging notes + active facts for a scenario DB (read-only). Usage: node db-stats.mjs <db>
import { DatabaseSync } from 'node:sqlite'
const db = new DatabaseSync(process.argv[2], { readOnly: true })
const one = (sql) => Object.values(db.prepare(sql).get())[0]
console.log(JSON.stringify({
  facts: one('SELECT COUNT(*) FROM facts'),
  active: one('SELECT COUNT(*) FROM facts WHERE invalid_at IS NULL AND archived_at IS NULL'),
  embeddings: one('SELECT COUNT(*) FROM fact_embeddings'),
  staging: db.prepare('SELECT session_id, text FROM staging_notes ORDER BY id').all(),
  activeFacts: db.prepare('SELECT id, text FROM facts WHERE invalid_at IS NULL AND archived_at IS NULL ORDER BY rowid').all(),
}))

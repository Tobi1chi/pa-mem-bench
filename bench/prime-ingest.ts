// Bench helper: write facts into dsh-prime-memory through its legacy memory_import tool (keeps type/validity fields; enabled only for ingest)
// (its real write path: L1 rows + FTS + incremental re-embedding), then wait for vectors.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'

export const name = 'bench-ingest'
export const inject = ['tools']
export interface Config { file: string; dataDir: string }
export const Config: Schema<Config> = Schema.object({ file: Schema.string().required(), dataDir: Schema.string().required() })

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function vecCount(dbPath: string): number {
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      for (const t of ['l1_vec_rowids', 'l1_vec']) {
        try { return Number((db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n) } catch { /* next */ }
      }
      return -1
    } finally { db.close() }
  } catch { return -1 }
}

export function apply(ctx: Context, config: Config): void {
  let done: Promise<void> | undefined
  const run = async (): Promise<void> => {
    const records = JSON.parse(readFileSync(config.file, 'utf8')) as Array<Record<string, unknown>>
    let tool: { execute: (a: unknown, e: unknown) => Promise<unknown> } | undefined
    for (let i = 0; i < 300 && !tool; i++) {
      tool = (ctx as any).tools.get('memory_import')
      if (!tool) await sleep(100)
    }
    if (!tool) throw new Error('bench-ingest: memory_import tool not registered')
    const exec = { agent: { id: 'bench-ingest', session: { header: { cwd: process.cwd() } } } }
    for (let i = 0; i < records.length; i += 150) {
      const r = await tool.execute({ records: records.slice(i, i + 150), scene: '外部导入/bench', source_id: 'bench' }, exec)
      console.error(`[bench-ingest] import ${JSON.stringify(r).slice(0, 400)}`)
    }
    const dbPath = join(config.dataDir, 'memory.db')
    let n = -1
    for (let t = 0; t < 180; t++) {
      n = vecCount(dbPath)
      if (n >= records.length) break
      await sleep(1000)
    }
    console.error(`[bench-ingest] vectors=${n} records=${records.length}`)
  }
  ;(ctx as any).on('agent/pre-step', async (_p: unknown, next: () => Promise<unknown>) => {
    done ??= run()
    await done
    return next()
  })
}

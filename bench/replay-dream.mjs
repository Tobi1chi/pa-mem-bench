// Replay Dreaming on the day-1 logs of an earlier scenario run (no agent turns): fresh seed DB +
// the day-1 entries (cut at the run's after_day1 snapshot) -> dream.ts. Writes state.jsonl in the
// run-scen.mjs format so judge-scen.mjs / score-scen.py work unchanged (dream fields only).
// Usage: RUN_TAG=<out> SCEN_SET=s1|s2 SRC_TAG=<earlier run tag> [PA_MEM_DIR=..] node replay-dream.mjs <relayPort>
import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, setCase } from './sandbox.mjs'

const [relayPort] = process.argv.slice(2)
const set = process.env.SCEN_SET ?? 's1'
const tag = process.env.RUN_TAG
const outDir = join(ROOT, 'results', tag)
mkdirSync(outDir, { recursive: true })
const data = JSON.parse(readFileSync(join(ROOT, 'bench', `memory-dataset-scenarios-${set}.json`), 'utf8'))
const srcStates = readFileSync(join(ROOT, 'results', process.env.SRC_TAG, 'state.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const srcData = join(ROOT, 'sbx-data', set === 's1' ? 'scen' : `scen-${set}`)
const stateFile = join(outDir, 'state.jsonl')
writeFileSync(stateFile, '')
const node = process.execPath
const stats = (dir) => JSON.parse(execFileSync(node, [join(ROOT, 'bench', 'db-stats.mjs'), join(dir, 'mem.db')]).toString())
const state = (scenario, phase, extra) => appendFileSync(stateFile, JSON.stringify({ scenario, phase, t: Date.now(), ...extra }) + '\n')

for (const s of data.scenarios) {
  const cut = srcStates.find((x) => x.scenario === s.id && x.phase === 'after_day1')?.t
  if (!cut) { console.log(`${s.id} skipped (no source run)`); continue }
  const day1 = readFileSync(join(srcData, s.id, 'day.jsonl'), 'utf8').split('\n').filter(Boolean)
    .filter((l) => Date.parse(JSON.parse(l).ts) <= cut)
  const dir = join(ROOT, 'sbx-data', 'replay', tag, s.id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  copyFileSync(join(ROOT, 'data', `pa-${set}.db`), join(dir, 'mem.db'))
  writeFileSync(join(dir, 'day.jsonl'), day1.map((l) => l + '\n').join(''))
  state(s.id, 'start', { db: stats(dir) })
  state(s.id, 'after_day1', { db: stats(dir), replayEntries: day1.length })
  await setCase([relayPort], `${tag}-${s.id}-dream`)
  const dream = JSON.parse(execFileSync(node, [join(ROOT, 'bench', 'dream.ts'), dir], {
    env: { ...process.env, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, BAILIAN_API_KEY: 'relay-dummy' },
  }).toString().trim().split('\n').at(-1))
  console.log(`${s.id} dream ${dream.status} ${dream.ms}ms new=${dream.newFacts.length} inv=${dream.invalidated.map((x) => x.id)} rejected=${JSON.stringify(dream.rejected)}`)
  state(s.id, 'dream', { dream, db: stats(dir) })
  state(s.id, 'end', { db: stats(dir) })
}

// Staging + Dreaming scenario runner (pa only, every agent turn sandboxed, guide on).
// For each scenario: fresh copy of the seed DB -> day-1 sessions -> Dreaming -> day-2 sessions,
// with DB snapshots in between. Usage: RUN_TAG=scen1 [SCEN_SET=s1|s2] node run-scen.mjs <proxyPort> <relayPort> [--only=SC01,..]
import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [proxyPort, relayPort] = process.argv.slice(2)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const outDir = join(ROOT, 'results', process.env.RUN_TAG ?? 'scen1')
mkdirSync(outDir, { recursive: true })
const set = process.env.SCEN_SET ?? 's1'
const data = JSON.parse(readFileSync(join(ROOT, 'bench', `memory-dataset-scenarios-${set}.json`), 'utf8'))
const turnsFile = join(outDir, 'turns.jsonl')
const stateFile = join(outDir, 'state.jsonl')
const done = new Set(existsSync(stateFile) ? readFileSync(stateFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.phase === 'end').map((x) => x.scenario) : [])
const node = process.execPath
const stats = (dir) => JSON.parse(execFileSync(node, [join(ROOT, 'bench', 'db-stats.mjs'), join(dir, 'mem.db')]).toString())
const state = (scenario, phase, extra) => appendFileSync(stateFile, JSON.stringify({ scenario, phase, t: Date.now(), ...extra }) + '\n')

for (const s of data.scenarios.filter((x) => (!only || only.includes(x.id)) && !done.has(x.id))) {
  const dir = join(ROOT, 'sbx-data', set === 's1' ? 'scen' : `scen-${set}`, s.id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  copyFileSync(join(ROOT, 'data', `pa-${set}.db`), join(dir, 'mem.db'))
  writeFileSync(join(dir, 'day.jsonl'), '')
  state(s.id, 'start', { db: stats(dir) })
  const turn = async (day, i, st) => {
    const id = `${s.id}-${day}-${i}`
    await setCase([proxyPort, relayPort], id)
    const wsDir = join(ROOT, 'sbx-ws', 'scen', id)
    rmSync(wsDir, { recursive: true, force: true })
    mkdirSync(wsDir, { recursive: true })
    const r = await runTurn({
      query: st.query, home: join(ROOT, 'sbx-homes', 'scen'), dbDir: dir, wsDir,
      env: {
        DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`,
        PA_MAX_STATIC_ENTITIES: '400', PA_GUIDE: '1', PA_STAGING: '1', PA_FEEDBACK: s.feedback ? '1' : '0',
      },
    })
    appendFileSync(turnsFile, JSON.stringify({ system: 'pa', id, scenario: s.id, day, step: i, ...st, ...r }) + '\n')
    console.log(`${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 50).replace(/\n/g, ' ')}`)
  }
  for (const [i, st] of s.day1.entries()) await turn('d1', i, st)
  state(s.id, 'after_day1', { db: stats(dir) })
  await setCase([relayPort], `${s.id}-dream`)
  const dream = JSON.parse(execFileSync(node, [join(ROOT, 'bench', 'dream.ts'), dir], {
    env: { ...process.env, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, BAILIAN_API_KEY: 'relay-dummy' },
  }).toString().trim().split('\n').at(-1))
  console.log(`${s.id} dream ${dream.status} ${dream.ms}ms new=${dream.newFacts.length} inv=${dream.invalidated.length}`)
  state(s.id, 'dream', { dream, db: stats(dir) })
  for (const [i, st] of s.day2.entries()) await turn('d2', i, st)
  state(s.id, 'end', { db: stats(dir) })
}

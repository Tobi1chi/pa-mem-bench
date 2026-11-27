// Work-noise interference test: does ordinary agent work between learning a fact and being asked about it hurt
// recall? Per arm: teach (all chosen MemBench scenarios, one chat per message) -> noise (K real work chats from the
// noise-gen.mjs pool, imported by noise-import.mjs) -> probes (one chat per probe). K = 0 skips the noise phase.
// Arms: pa-k<K> (pa bench plugin, deepseek-flash agent, one Dreaming run after teach and one per 60 noise chats, as
// nightly runs would) and world<N>-k<K> (dsh-world 0.8.5 memoryTurns N, gpt-6-luna agent, noise chats copied into
// her room so her archive and recent-turn window hold them). Probe rows use run-mb.mjs's format, so judge-mb.mjs
// scores them. MemBench scenarios are used to measure only, never to tune src/.
// Usage: RUN_TAG=wn node run-noise.mjs <arm> <teach|noise|probe> <proxyPort> <relayPort>
//          [--scen=chat-pet,chat-housing,work-deploy] [--gen=<genHome>,..]   (relayPort: OpenAI relay for world arms)
import { execFileSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'
import { dayLogEntries, importWorld, poolSessions } from './noise-import.mjs'

const [arm, phase, proxyPort, relayPort] = process.argv.slice(2)
const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)
const scen = (opt('scen') ?? 'chat-pet,chat-housing,work-deploy').split(',')
const m = arm.match(/^(pa|world(\d+))-k(\d+)$/)
if (!m) throw new Error(`arm must be pa-k<K> or world<N>-k<K>: ${arm}`)
const [, base, worldTurns, kStr] = m
const K = Number(kStr)
const tag = process.env.RUN_TAG ?? 'wn'
const outDir = join(ROOT, 'results', tag)
mkdirSync(outDir, { recursive: true })
const scDir = join(ROOT, 'bench', 'membench', 'scenarios')
const scenarios = scen.map((id) => JSON.parse(readFileSync(join(scDir, `${id}.json`), 'utf8')))
const turnsFile = join(outDir, `${arm}-turns.jsonl`)
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const storeDir = join(ROOT, 'sbx-data', tag, arm)
const home = join(ROOT, 'sbx-homes', `noise-${tag}-${arm}`)
const node = process.execPath
const passEnv = Object.fromEntries(['PA_EMBED_URL', 'PA_EMBED_MODEL', 'PA_EMBED_INSTRUCT', 'PA_CHAT_MODEL'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]))
const log = (x) => appendFileSync(turnsFile, JSON.stringify({ system: arm, t: Date.now(), ...x }) + '\n')

if (phase === 'teach') {
  rmSync(turnsFile, { force: true })
  rmSync(storeDir, { recursive: true, force: true })
  mkdirSync(storeDir, { recursive: true })
  if (base === 'pa') { rmSync(home, { recursive: true, force: true }); cpSync(join(ROOT, 'sbx-homes', 'pa'), home, { recursive: true }) }
  else execFileSync('bash', [join(ROOT, 'bench', 'world-setup.sh'), home, worldTurns], { stdio: 'ignore' })
}

const c = base === 'pa'
  ? { home, dbDir: storeDir,
      env: { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, PA_GUIDE: '1', PA_FEEDBACK: '0',
             PA_STAGING: '1', PA_MAX_STATIC_ENTITIES: '400', PA_AUTO_RECALL: '1', ...passEnv } }
  : { home, keepSessions: true, chdir: '/opt/app/home/worlds/default/room',
      env: { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`, OPENAI_BASE_URL: `http://127.0.0.1:${relayPort}/v1`, OPENAI_API_KEY: 'sandbox-dummy',
             ...(process.env.AGENT_EFFORT ? { AGENT_EFFORT: process.env.AGENT_EFFORT } : {}) } }

async function turn(id, query) {
  await setCase([proxyPort, relayPort], id)
  const wsDir = join(ROOT, 'sbx-ws', tag, arm, id)
  rmSync(wsDir, { recursive: true, force: true })
  mkdirSync(wsDir, { recursive: true })
  return runTurn({ query, wsDir, ...c })
}
function dream(label) {
  execFileSync('bash', ['-c', `curl -s -X POST -d '{"id":"${label}"}' http://127.0.0.1:${relayPort}/_case >/dev/null`])
  const out = execFileSync(node, [join(ROOT, 'bench', 'dream.ts'), storeDir], {
    env: { ...process.env, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, BAILIAN_API_KEY: 'relay-dummy' }, maxBuffer: 64 << 20,
  }).toString().trim().split('\n').at(-1)
  const d = JSON.parse(out)
  writeFileSync(join(storeDir, 'day.jsonl'), '')
  log({ phase: 'dream', label, dream: d })
  console.log(`${arm} dream ${label} ${d.status} ${d.ms}ms entries=${d.entries} new=${d.newFacts.length} inv=${d.invalidated.length}`)
}

if (phase === 'teach') {
  for (const sc of scenarios) {
    let k = 0
    for (const s of sc.sessions) for (const msg of s.messages) {
      const id = `${sc.id}-${s.kind}-${k++}`
      const r = await turn(id, msg)
      log({ phase: 'teach', id, scenario: sc.id, kind: s.kind, query: msg, ...r })
      console.log(`${arm} ${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
    }
  }
  if (base === 'pa') dream('teach-dream')
  log({ phase: 'teach-end' })
} else if (phase === 'noise') {
  if (K === 0) process.exit(0)
  const rows = read(turnsFile)
  if (!rows.some((x) => x.phase === 'teach-end')) throw new Error('teach phase not finished')
  if (rows.some((x) => x.phase === 'noise-end')) { console.log('noise already imported'); process.exit(0) }
  const lastTeach = Math.max(...rows.filter((x) => x.phase === 'teach').map((x) => x.tExit))
  const pool = poolSessions((opt('gen') ?? '').split(',').filter(Boolean))
  // A generator task that died early leaves no session; up to 2% short of K is accepted and the real count logged.
  if (pool.length < Math.ceil(K * 0.98)) throw new Error(`noise pool has ${pool.length} sessions, need ${K}`)
  const sessions = pool.slice(0, K)
  if (sessions[0].createdAt <= lastTeach) throw new Error('noise pool is older than this arm\'s teach turns')
  if (base === 'pa') {
    for (let i = 0; i < sessions.length; i += 60) {
      writeFileSync(join(storeDir, 'day.jsonl'), sessions.slice(i, i + 60).flatMap(dayLogEntries).map((e) => JSON.stringify(e)).join('\n') + '\n')
      dream(`noise-dream-${i / 60}`)
    }
  } else importWorld(sessions, home)
  log({ phase: 'noise-end', k: sessions.length, first: sessions[0].id, last: sessions.at(-1).id })
  console.log(`${arm} imported ${sessions.length} noise chats`)
} else if (phase === 'probe') {
  const rows = read(turnsFile)
  if (K > 0 && !rows.some((x) => x.phase === 'noise-end')) throw new Error('noise phase not finished')
  const done = new Set(rows.filter((x) => x.phase === 'probe').map((x) => x.id))
  for (const sc of scenarios) for (const [i, p] of sc.probes.entries()) {
    const id = `${sc.id}-probe-${i}`
    if (done.has(id)) continue
    const r = await turn(id, p.q)
    log({ phase: 'probe', id, scenario: sc.id, family: sc.family, type: p.type, judge: p.judge, gold: p.gold ?? null, stale: p.stale ?? null, marker: sc.marker, query: p.q, ...r })
    console.log(`${arm} ${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
  }
} else throw new Error(`unknown phase ${phase}`)

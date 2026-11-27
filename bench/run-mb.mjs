// DSH-MemBench dialog track (drscrewdriver/dsh-prime-memory bench/scenarios, MIT; SHA in membench/SOURCE_SHA),
// ported to this sandboxed harness so pa / prime / mnemon run the same 20 scenarios (65 teaching messages,
// 140 probes) through their own write paths. As in the original: one store per arm that starts empty and
// accumulates across all scenarios in file order (later probes see earlier scenarios' memories); per scenario
// teach -> reinforce -> change -> wait for memory to land -> probes. Differences from the original runner:
// every message / probe is its own headless session (the original keeps a teach session or the probe set in
// one multi-turn session), and each system's own landing step replaces prime's records-file wait:
//   pa     — staging during the turns, then one Dreaming run per scenario (dream.ts);
//   prime  — capture + distill on (prime-write-bench.yml), one keep-alive settle session after each teach turn;
//   mnemon — writeEnabled + lifecycleEnabled: the agent saves with its own tools, no background step;
//   world<N> — dsh-world 0.8.5 with memoryTurns N (world-setup.sh): every turn is a new chat in her room, opened the
//            desktop way by world-bench-runner; her archive / wiki / recent-turn window are the memory, no
//            landing step. Agent model gpt-6-luna (not deepseek-flash as for the other arms); the third argument
//            is the OpenAI relay port (openai-relay.mjs) instead of the Bailian relay.
// Usage: RUN_TAG=mb node run-mb.mjs <pa|prime|mnemon|world<N>> <proxyPort> <relayPort> [--only=chat-pet,..]
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [arm, proxyPort, relayPort] = process.argv.slice(2)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const tag = process.env.RUN_TAG ?? 'mb'
const outDir = join(ROOT, 'results', tag)
mkdirSync(outDir, { recursive: true })
const scDir = join(ROOT, 'bench', 'membench', 'scenarios')
const scenarios = readdirSync(scDir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(scDir, f), 'utf8')))
const turnsFile = join(outDir, `${arm}-turns.jsonl`)
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const done = new Set(read(turnsFile).filter((x) => x.phase === 'end').map((x) => x.scenario))
const SETTLE_S = Number(process.env.SETTLE_S ?? 30)
const storeDir = join(ROOT, 'sbx-data', tag, arm)
if (done.size === 0) rmSync(storeDir, { recursive: true, force: true })
mkdirSync(storeDir, { recursive: true })
const worldTurns = arm.match(/^world(\d+)$/)?.[1]
const worldHome = join(ROOT, 'sbx-homes', `world-${tag}-${arm}`)
if (worldTurns && done.size === 0) execFileSync('bash', [join(ROOT, 'bench', 'world-setup.sh'), worldHome, worldTurns], { stdio: 'ignore' })
const node = process.execPath
const passEnv = Object.fromEntries(['PA_EMBED_URL', 'PA_EMBED_MODEL', 'PA_EMBED_INSTRUCT', 'PA_CHAT_MODEL'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]))

function cfg() {
  const base = { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic` }
  if (arm === 'pa') return {
    home: join(ROOT, 'sbx-homes', 'pa'), dbDir: storeDir,
    env: { ...base, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, PA_GUIDE: '1', PA_FEEDBACK: '0', PA_STAGING: '1',
           PA_MAX_STATIC_ENTITIES: '400', PA_AUTO_RECALL: '1', ...passEnv },
  }
  if (arm === 'prime') return {
    home: join(ROOT, 'sbx-homes', 'prime'),
    binds: [[storeDir, '/var/lib/prime'], [join(ROOT, 'bench', 'prime-write-bench.yml'), '/opt/app/bench/prime-bench.yml', 'ro']],
    dshArgs: ['--patch', '/opt/app/bench/prime-bench.yml'],
    env: { ...base, PRIME_DATA_DIR: '/var/lib/prime', PRIME_WEB_PORT: '19843', PRIME_EMB_BASE: `http://127.0.0.1:${process.env.EMB_PORT ?? '18899'}/v1` },
  }
  if (arm === 'mnemon') {
    const yml = join(ROOT, 'sbx-data', tag, 'mnemon-write.yml')
    writeFileSync(yml, readFileSync(join(ROOT, 'bench', 'mnemon-overrides.yml'), 'utf8')
      .replace('https://dashscope.aliyuncs.com/compatible-mode/v1', `http://127.0.0.1:${relayPort}/compatible-mode/v1`)
      .replace('writeEnabled: false', 'writeEnabled: true')
      .replace('lifecycleEnabled: false', 'lifecycleEnabled: true'))
    return {
      home: join(ROOT, 'sbx-homes', 'mnemon'),
      binds: [[storeDir, '/var/lib/mnemon'], [yml, '/opt/app/bench/mnemon.yml', 'ro']],
      dshArgs: ['--patch', '/opt/app/bench/mnemon.yml'],
      env: { ...base, MNEMON_DATA_DIR: '/var/lib/mnemon' },
    }
  }
  if (worldTurns) return {
    home: worldHome, keepSessions: true, chdir: '/opt/app/home/worlds/default/room',
    env: { ...base, OPENAI_BASE_URL: `http://127.0.0.1:${relayPort}/v1`, OPENAI_API_KEY: 'sandbox-dummy',
           ...(process.env.AGENT_EFFORT ? { AGENT_EFFORT: process.env.AGENT_EFFORT } : {}) },
  }
  throw new Error(`unknown arm ${arm}`)
}
const c = cfg()
const log = (x) => appendFileSync(turnsFile, JSON.stringify({ system: arm, t: Date.now(), ...x }) + '\n')
async function turn(id, query) {
  await setCase([proxyPort, relayPort], id)
  const wsDir = join(ROOT, 'sbx-ws', tag, arm, id)
  rmSync(wsDir, { recursive: true, force: true })
  mkdirSync(wsDir, { recursive: true })
  return runTurn({ query, wsDir, ...c })
}

for (const sc of scenarios.filter((x) => (!only || only.includes(x.id)) && !done.has(x.id))) {
  let k = 0
  for (const s of sc.sessions) for (const m of s.messages) {
    const id = `${sc.id}-${s.kind}-${k++}`
    const r = await turn(id, m)
    log({ phase: 'teach', id, scenario: sc.id, kind: s.kind, query: m, ...r })
    console.log(`${arm} ${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
    if (arm === 'prime') {
      const sr = await turn(`${id}-settle`, `用 bash 执行 sleep ${SETTLE_S}，然后只回复 ok`)
      log({ phase: 'settle', id: `${id}-settle`, scenario: sc.id, code: sr.code, ms: sr.tExit - sr.t0 })
    }
  }
  if (arm === 'pa') {
    await setCase([relayPort], `${sc.id}-dream`)
    const out = execFileSync(node, [join(ROOT, 'bench', 'dream.ts'), storeDir], {
      env: { ...process.env, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, BAILIAN_API_KEY: 'relay-dummy' },
    }).toString().trim().split('\n').at(-1)
    const dream = JSON.parse(out)
    writeFileSync(join(storeDir, 'day.jsonl'), '')
    log({ phase: 'dream', scenario: sc.id, dream })
    console.log(`${sc.id} dream ${dream.status} ${dream.ms}ms new=${dream.newFacts.length} inv=${dream.invalidated.length}`)
  }
  for (const [i, p] of sc.probes.entries()) {
    const id = `${sc.id}-probe-${i}`
    const r = await turn(id, p.q)
    log({ phase: 'probe', id, scenario: sc.id, family: sc.family, type: p.type, judge: p.judge, gold: p.gold ?? null, stale: p.stale ?? null, marker: sc.marker, query: p.q, ...r })
    console.log(`${arm} ${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
  }
  log({ phase: 'end', scenario: sc.id })
}

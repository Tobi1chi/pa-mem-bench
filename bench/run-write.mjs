// Write-path comparison on the S2 scenarios for prime and mnemon (pa ran the same scenarios as
// results/fix1-s2 with staging + Dreaming). Each system uses its own write mechanism, in sandbox:
//   prime  — capture + background L1 extraction on (prime-write-bench.yml), auto inject on;
//   mnemon — writeEnabled + lifecycleEnabled (its defaults): the agent saves with mnemon's write tools and the
//            runtime USER.md/MEMORY.md snapshot is injected on later turns.
// Per scenario: fresh copy of the seed store -> day-1 sessions -> settle step -> day-2 sessions.
// Settle: after each day-1 turn prime gets one keep-alive session so its background extraction lands;
// mnemon has no background step. Usage: RUN_TAG=w1 node run-write.mjs <prime|mnemon> <proxyPort> <relayPort> [--only=SA01,..]
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [arm, proxyPort, relayPort] = process.argv.slice(2)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const tag = process.env.RUN_TAG ?? 'w1'
const outDir = join(ROOT, 'results', tag)
mkdirSync(outDir, { recursive: true })
const data = JSON.parse(readFileSync(join(ROOT, 'bench', 'memory-dataset-scenarios-s2.json'), 'utf8'))
const turnsFile = join(outDir, `${arm}-turns.jsonl`)
const done = new Set(existsSync(turnsFile) ? readFileSync(turnsFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.phase === 'end').map((x) => x.scenario) : [])
const SETTLE_S = Number(process.env.SETTLE_S ?? 30)

function cfg(storeDir) {
  const base = { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic` }
  if (arm === 'prime') return {
    home: join(ROOT, 'sbx-homes', 'prime'),
    binds: [[storeDir, '/var/lib/prime'], [join(ROOT, 'bench', 'prime-write-bench.yml'), '/opt/app/bench/prime-bench.yml', 'ro']],
    dshArgs: ['--patch', '/opt/app/bench/prime-bench.yml'],
    env: { ...base, PRIME_DATA_DIR: '/var/lib/prime', PRIME_WEB_PORT: '19833', PRIME_EMB_BASE: `http://127.0.0.1:${process.env.EMB_PORT ?? '18899'}/v1` },
  }
  const yml = join(ROOT, 'sbx-data', tag, 'mnemon-write.yml')
  mkdirSync(join(ROOT, 'sbx-data', tag), { recursive: true })
  writeFileSync(yml, readFileSync(join(ROOT, 'bench', 'mnemon-overrides.yml'), 'utf8')
    .replace('https://dashscope.aliyuncs.com/compatible-mode/v1', `http://127.0.0.1:${relayPort}/compatible-mode/v1`)
    .replace('writeEnabled: false', 'writeEnabled: true')
    // Runtime USER.md/MEMORY.md is only injected ("wake" snapshot) with lifecycleEnabled, mnemon's default.
    .replace('lifecycleEnabled: false', 'lifecycleEnabled: true'))
  return {
    home: join(ROOT, 'sbx-homes', 'mnemon'),
    binds: [[storeDir, '/var/lib/mnemon'], [yml, '/opt/app/bench/mnemon.yml', 'ro']],
    dshArgs: ['--patch', '/opt/app/bench/mnemon.yml'],
    env: { ...base, MNEMON_DATA_DIR: '/var/lib/mnemon' },
  }
}

const log = (x) => appendFileSync(turnsFile, JSON.stringify({ system: arm, t: Date.now(), ...x }) + '\n')
for (const s of data.scenarios.filter((x) => (!only || only.includes(x.id)) && !done.has(x.id))) {
  const storeDir = join(ROOT, 'sbx-data', tag, arm, s.id)
  rmSync(storeDir, { recursive: true, force: true })
  cpSync(join(ROOT, 'data', `${arm}-s2`), storeDir, { recursive: true })
  const c = cfg(storeDir)
  const turn = async (day, i, st) => {
    const id = `${s.id}-${day}-${i}`
    await setCase([proxyPort, relayPort], id)
    const wsDir = join(ROOT, 'sbx-ws', tag, arm, id)
    rmSync(wsDir, { recursive: true, force: true })
    mkdirSync(wsDir, { recursive: true })
    const r = await runTurn({ query: st.query, wsDir, ...c })
    log({ phase: 'turn', id, scenario: s.id, day, step: i, ...st, ...r })
    console.log(`${arm} ${id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 50).replace(/\n/g, ' ')}`)
    if (arm === 'prime' && day === 'd1') await settle(`${id}-settle`)
  }
  // prime distils in the background of a long-running host; a headless turn exits right after the
  // answer and cuts that work off ("inactive context"). After each day-1 turn, keep one throwaway
  // session alive (~SETTLE_S seconds) so pending slices are extracted, as they would be in the host.
  const settle = async (sid) => {
    await setCase([proxyPort, relayPort], sid)
    const wsDir = join(ROOT, 'sbx-ws', tag, arm, sid)
    rmSync(wsDir, { recursive: true, force: true })
    mkdirSync(wsDir, { recursive: true })
    const r = await runTurn({ query: `用 bash 执行 sleep ${SETTLE_S}，然后只回复 ok`, wsDir, ...c })
    log({ phase: 'settle_turn', id: sid, scenario: s.id, code: r.code, ms: r.tExit - r.t0 })
  }
  for (const [i, st] of s.day1.entries()) await turn('d1', i, st)
  log({ phase: 'settle', scenario: s.id })
  for (const [i, st] of s.day2.entries()) await turn('d2', i, st)
  log({ phase: 'end', scenario: s.id })
}

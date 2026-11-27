// H3 cross-plugin runner: one arm per process, cases sequential, every turn sandboxed (sandbox.mjs).
// Arms: pa (auto recall + guide), patool (same engine, no auto recall, tool-only guide),
//       prime (dsh-prime-memory, auto inject), mnemon (dsh-mnemon, tool recall only).
// Each case gets a fresh copy of the arm's seed store, so no case sees state left by an earlier one
// (prime keeps recall-usage stats; pa bumps rescue counters on deep search).
// paold: same as pa but runs the frozen pre-change bundle (pa-bundle-old) for before/after A/B.
// CASES=cases-h4.json PA_DB=pa-h4.db switch the dataset (defaults: H3).
// Usage: RUN_TAG=h3 node run-h3.mjs <arm> <proxyPort> <relayPort> [--only=ID,..] [--limit=N]
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [arm, proxyPort, relayPort] = process.argv.slice(2)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? Infinity)
const tag = process.env.RUN_TAG ?? 'h3'
const outDir = join(ROOT, 'results', tag)
mkdirSync(outDir, { recursive: true })
const data = JSON.parse(readFileSync(join(ROOT, 'bench', process.env.CASES ?? 'cases-h3.json'), 'utf8'))
const EMB_PORT = process.env.EMB_PORT ?? '18899'
const WEB_PORT = { prime: '19823' }

function armConfig(caseDir) {
  const base = { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic` }
  if (arm === 'pa' || arm === 'patool' || arm === 'paold') {
    cpSync(join(ROOT, 'data', process.env.PA_DB ?? 'pa-h3.db'), join(caseDir, 'mem.db'))
    return {
      home: join(ROOT, 'sbx-homes', arm === 'paold' ? 'pa' : arm), dbDir: caseDir,
      ...(arm === 'paold' ? { bundle: join(ROOT, 'pa-bundle-old') } : {}),
      env: { ...base, PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`, PA_GUIDE: '1', PA_FEEDBACK: '0', PA_STAGING: '0',
             PA_MAX_STATIC_ENTITIES: process.env.PA_MAX_STATIC ?? '400', PA_AUTO_RECALL: arm === 'patool' ? '0' : '1',
             // stress setup (local embedder, chat model override): passed through only when set
             ...Object.fromEntries(['PA_EMBED_URL', 'PA_EMBED_MODEL', 'PA_EMBED_INSTRUCT', 'PA_CHAT_MODEL'].filter((k) => process.env[k]).map((k) => [k, process.env[k]])) },
    }
  }
  if (arm === 'prime') {
    cpSync(join(ROOT, 'data', 'prime-h3'), caseDir, { recursive: true })
    return {
      home: join(ROOT, 'sbx-homes', 'prime'),
      binds: [[caseDir, '/var/lib/prime'], [join(ROOT, 'bench', 'prime-bench.yml'), '/opt/app/bench/prime-bench.yml', 'ro']],
      dshArgs: ['--patch', '/opt/app/bench/prime-bench.yml'],
      env: { ...base, PRIME_DATA_DIR: '/var/lib/prime', PRIME_WEB_PORT: WEB_PORT.prime, PRIME_EMB_BASE: `http://127.0.0.1:${EMB_PORT}/v1` },
    }
  }
  if (arm === 'mnemon') {
    cpSync(join(ROOT, 'data', 'mnemon-h3'), caseDir, { recursive: true })
    // dsh-mnemon validates its config before !!js is evaluated, so the relay address goes in as a literal.
    const yml = join(ROOT, 'sbx-data', tag, 'mnemon.yml')
    writeFileSync(yml, readFileSync(join(ROOT, 'bench', 'mnemon-overrides.yml'), 'utf8')
      .replace('https://dashscope.aliyuncs.com/compatible-mode/v1', `http://127.0.0.1:${relayPort}/compatible-mode/v1`))
    return {
      home: join(ROOT, 'sbx-homes', 'mnemon'),
      binds: [[caseDir, '/var/lib/mnemon'], [yml, '/opt/app/bench/mnemon.yml', 'ro']],
      dshArgs: ['--patch', '/opt/app/bench/mnemon.yml'],
      env: { ...base, MNEMON_DATA_DIR: '/var/lib/mnemon' },
    }
  }
  throw new Error(`unknown arm ${arm}`)
}

const outFile = join(outDir, `${arm}.jsonl`)
const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : [])
const cases = data.cases.filter((c) => (!only || only.includes(c.id)) && !done.has(c.id)).slice(0, limit)
for (const c of cases) {
  const caseDir = join(ROOT, 'sbx-data', tag, arm, c.id)
  const wsDir = join(ROOT, 'sbx-ws', tag, arm, c.id)
  for (const d of [caseDir, wsDir]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }) }
  const cfg = armConfig(caseDir)
  await setCase([proxyPort, relayPort], c.id)
  const r = await runTurn({ query: c.query, wsDir, ...cfg })
  appendFileSync(outFile, JSON.stringify({ system: arm, id: c.id, persona: c.persona, subtype: c.subtype, query: c.query, ...r }) + '\n')
  console.log(`${arm} ${c.id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
}

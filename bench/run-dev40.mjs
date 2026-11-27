// A/B runner for the pa memory guide on the 40-case v3 dev subset, every turn sandboxed.
// Usage: RUN_TAG=dev40 node run-dev40.mjs <arm: base|guide> <proxyPort> <relayPort> [--only=ID,ID]
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [arm, proxyPort, relayPort] = process.argv.slice(2)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const outDir = join(ROOT, 'results', process.env.RUN_TAG ?? 'dev40')
mkdirSync(outDir, { recursive: true })
const data = JSON.parse(readFileSync(join(ROOT, 'bench', 'cases-dev40.json'), 'utf8'))
const outFile = join(outDir, `${arm}.jsonl`)
const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : [])

for (const c of data.cases.filter((x) => (!only || only.includes(x.id)) && !done.has(x.id))) {
  await setCase([proxyPort, relayPort], c.id)
  const wsDir = join(ROOT, 'sbx-ws', arm, c.id)
  rmSync(wsDir, { recursive: true, force: true })
  mkdirSync(wsDir, { recursive: true })
  const r = await runTurn({
    query: c.query,
    home: join(ROOT, 'sbx-homes', arm),
    dbDir: join(ROOT, 'sbx-data', `dev40-${arm}`),
    wsDir,
    env: {
      DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`,
      PA_BAILIAN_BASE: `http://127.0.0.1:${relayPort}`,
      PA_MAX_STATIC_ENTITIES: String(data.config?.maxStaticEntities ?? 60),
      PA_GUIDE: arm === 'guide' ? '1' : '0',
    },
  })
  appendFileSync(outFile, JSON.stringify({ system: arm, id: c.id, persona: c.persona, subtype: c.subtype, query: c.query, ...r }) + '\n')
  console.log(`${arm} ${c.id} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
}

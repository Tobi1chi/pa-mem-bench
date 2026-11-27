// Cross-plugin benchmark runner (one system per process; cases run sequentially).
// For every case: tell the recording proxy which case is running, run one real DSH headless turn
// with the case question, timestamp every --json event line as it arrives, keep the final answer.
// Usage: node runner.mjs <system: pa|prime|mnemon> <proxyPort> [--limit=N] [--only=ID,ID]
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.env.PA_BENCH_ROOT ?? join(import.meta.dirname, '..')
const [system, portArg] = process.argv.slice(2)
const port = Number(portArg)
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? Infinity)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const outDir = join(ROOT, 'results', process.env.RUN_TAG ?? 'run')
mkdirSync(outDir, { recursive: true })
const data = JSON.parse(readFileSync(join(ROOT, 'bench', 'cases-100.json'), 'utf8'))
const MAX_STATIC = { h1: 400, h2: 60 } // pa-memory: same directory cap the hold-out evals use

function envFor(persona) {
  const e = { ...process.env, DSH_TELEMETRY_DISABLED: '1', DEEPSEEK_BASE_URL: `http://127.0.0.1:${port}/anthropic`, DSH_HOME: join(ROOT, 'homes', system) }
  const args = ['--profile', 'headless']
  if (system === 'pa') {
    e.PA_MEMORY_DB = join(ROOT, 'data', `pa-${persona}.db`)
    e.PA_MAX_STATIC_ENTITIES = String(MAX_STATIC[persona])
  } else if (system === 'prime') {
    e.PRIME_DATA_DIR = join(ROOT, 'data', `prime-${persona}`)
    e.PRIME_WEB_PORT = String(port + 1000)
    args.push('--patch', join(ROOT, 'bench', 'prime-bench.yml'))
  } else if (system === 'mnemon') {
    e.MNEMON_DATA_DIR = join(ROOT, 'data', `mnemon-${persona}`)
    args.push('--patch', join(ROOT, 'bench', 'mnemon-overrides.yml'))
  }
  return { env: e, args }
}

function runCase(c) {
  return new Promise((resolve) => {
    const { env, args } = envFor(c.persona)
    // Fresh empty workspace per (system, case): agents write notes with bash/write, and a shared cwd
    // would leak one system's recalled facts into another system's later turns.
    const cwd = join(ROOT, 'ws', system, c.id)
    rmSync(cwd, { recursive: true, force: true })
    mkdirSync(cwd, { recursive: true })
    const t0 = Date.now()
    const events = []
    const child = spawn(join(ROOT, 'node_modules/.bin/dsh'), [...args, '--json', c.query], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += d.toString()
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i)
        buf = buf.slice(i + 1)
        if (!line.trim()) continue
        try { events.push({ t: Date.now(), ...JSON.parse(line) }) } catch { events.push({ t: Date.now(), raw: line }) }
      }
    })
    let stderr = ''
    child.stderr.on('data', (d) => { stderr += d.toString() })
    const timer = setTimeout(() => child.kill('SIGTERM'), 240_000)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve({ code, t0, tExit: Date.now(), events, stderr: stderr.slice(-4000) })
    })
  })
}

const outFile = join(outDir, `${system}.jsonl`)
const done = new Set(process.env.RESUME && existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : [])
const cases = data.cases.filter((c) => (!only || only.includes(c.id)) && !done.has(c.id)).slice(0, limit)
for (const c of cases) {
  await fetch(`http://127.0.0.1:${port}/_case`, { method: 'POST', body: JSON.stringify({ id: c.id }) })
  const r = await runCase(c)
  const final = r.events.find((e) => e.type === 'final')
  appendFileSync(join(outDir, `${system}.jsonl`), JSON.stringify({ system, id: c.id, persona: c.persona, subtype: c.subtype, query: c.query, ...r, answer: final?.text ?? null }) + '\n')
  console.log(`${system} ${c.id} code=${r.code} ${r.tExit - r.t0}ms ${(final?.text ?? '').slice(0, 40).replace(/\n/g, ' ')}`)
}

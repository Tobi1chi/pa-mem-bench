// Work-noise pool for the work-noise interference test: one dsh-world home per project (memoryTurns 3, so the
// pool stays cheap), the project's tasks from noise-tasks.json run one per chat in her room, in order, through
// world-bench-runner (gpt-6-luna). The sessions these turns leave are real work sessions (tool calls, interim
// narration, reports); noise-import.mjs copies them into the arms. Resumable: tasks already logged are skipped.
// Usage: node noise-gen.mjs <genHome> <project> <proxyPort> <openaiPort> [--n=80]
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [home, project, proxyPort, openaiPort] = process.argv.slice(2)
const n = Number(process.argv.find((a) => a.startsWith('--n='))?.slice(4) ?? 80)
const tasks = JSON.parse(readFileSync(join(ROOT, 'bench', 'noise-tasks.json'), 'utf8'))[project].slice(0, n)
const logFile = join(home, 'noise-log.jsonl')
if (!existsSync(home)) execFileSync('bash', [join(ROOT, 'bench', 'world-setup.sh'), home, '3'], { stdio: 'ignore' })
const done = new Set(existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).i) : [])
const wsDir = join(ROOT, 'sbx-ws', 'noise-gen', project)
mkdirSync(wsDir, { recursive: true })
await setCase([proxyPort, openaiPort], `noise-${project}`)
for (const [i, task] of tasks.entries()) {
  if (done.has(i)) continue
  const r = await runTurn({
    query: task, home, wsDir, keepSessions: true, chdir: '/opt/app/home/worlds/default/room', timeoutMs: 300_000,
    // Full access inside the bench's own bwrap: DSH's nested confinement (Landlock launcher) cannot start commands
    // here, which left the agent unable to run anything that writes.
    env: { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`, OPENAI_BASE_URL: `http://127.0.0.1:${openaiPort}/v1`, OPENAI_API_KEY: 'sandbox-dummy',
           DSH_PERMISSION_MODE: 'danger-full-access' },
  })
  appendFileSync(logFile, JSON.stringify({ i, project, task, code: r.code, t0: r.t0, ms: r.tExit - r.t0, answer: r.answer }) + '\n')
  console.log(`${project} ${i} code=${r.code} ${r.tExit - r.t0}ms ${(r.answer ?? '').slice(0, 50).replace(/\n/g, ' ')}`)
}

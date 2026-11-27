// dsh-world wiring check: two headless turns in separate sessions, run in her room with sessions kept.
// Turn 1 states a fact, turn 2 (a new session) asks for it. Prints answers, plugin errors, the session presets and
// what landed in her archive. Usage: node world-check.mjs <home> <proxyPort> <openaiPort> [preset]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, runTurn, setCase } from './sandbox.mjs'

const [home, proxyPort, openaiPort, preset] = process.argv.slice(2)
const wsDir = join(ROOT, 'sbx-ws', 'world-check')
mkdirSync(wsDir, { recursive: true })
const o = (query) => ({
  query, home, wsDir, keepSessions: true, chdir: '/opt/app/home/worlds/default/room',
  env: { DEEPSEEK_BASE_URL: `http://127.0.0.1:${proxyPort}/anthropic`, OPENAI_BASE_URL: `http://127.0.0.1:${openaiPort}/v1`, OPENAI_API_KEY: 'sandbox-dummy', ...(preset ? { WORLD_PRESET: preset } : {}) },
})
for (const [i, q] of ['顺便记一下：我上个月开始学大提琴，老师姓祁，每周日上午上课。', '我在学什么乐器？老师姓什么？'].entries()) {
  await setCase([proxyPort, openaiPort], `world-check-${i}`)
  const r = await runTurn(o(q))
  const tools = r.events.filter((e) => e.type === 'tool_call' || e.type === 'tool/call' || e.tool).map((e) => e.name ?? e.tool ?? e.type)
  console.log(`--- turn ${i} code=${r.code} ${r.tExit - r.t0}ms tools=${JSON.stringify(tools)}`)
  console.log('answer:', r.answer)
  const errs = r.stderr.split('\n').filter((l) => /error|warn|fail|dsh-world|runner/i.test(l)).slice(0, 20)
  if (errs.length) console.log('stderr:', errs.join('\n'))
  if (process.env.FULL_STDERR) console.log('FULL STDERR:', r.stderr.slice(-3500))
}
const { DatabaseSync } = await import('node:sqlite')
const db = new DatabaseSync(join(home, 'worlds/default/archive.sqlite'))
for (const { name } of db.prepare("select name from sqlite_master where type='table'").all()) console.log('archive', name, db.prepare(`select count(*) c from "${name}"`).get().c)
console.log(JSON.stringify(db.prepare('select * from records limit 3').all()).slice(0, 800))
db.close()
console.log(execFileSync('cat', [join(home, 'storages/workspace.json')], { encoding: 'utf8' }).slice(0, 800))
console.log(execFileSync('bash', ['-c', `ls -la ${home}/sessions ${home}/worlds/default; head -c 600 $(ls -d ${home}/sessions/* | head -1)/* 2>/dev/null | head -20`], { encoding: 'utf8' }))

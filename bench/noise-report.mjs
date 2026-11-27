// Work-noise interference test summary (run-noise.mjs / noise-bench.sh): per arm, probe score (judge-mb.mjs) overall
// and per scenario, and per probe chat its largest model request (the full context it worked in: system prompt,
// tools, dsh-world's memory block or pa's recall, its own tool results; the first request is the small title call),
// the total input tokens over all its requests, and the request count. World arms read the OpenAI relay logs, pa arms the DeepSeek proxy logs.
// Usage: node noise-report.mjs <resultsDir>
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const arms = readdirSync(dir).filter((f) => f.endsWith('-judge.jsonl')).map((f) => f.slice(0, -12)).sort()
const prompt = (u) => (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
const mean = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
const rows = []
for (const arm of arms) {
  const judged = read(join(dir, `${arm}-judge.jsonl`))
  const byScen = {}
  for (const j of judged) (byScen[j.scenario] ??= [0, 0]), (byScen[j.scenario][0] += j.score), (byScen[j.scenario][1] += 1)
  const logDir = join(dir, arm.startsWith('world') ? `openai-${arm}` : `proxy-${arm}`)
  const peak = [], total = [], reqs = []
  for (const j of judged) {
    const calls = read(join(logDir, `${j.id}.jsonl`)).filter((x) => x.usage && Object.keys(x.usage).length)
    // OpenAI's input_tokens already include cached ones; Anthropic-style usage splits them out.
    const size = (x) => (arm.startsWith('world') ? x.usage.input_tokens ?? 0 : prompt(x.usage))
    if (!calls.length) continue
    peak.push(Math.max(...calls.map(size))); total.push(calls.reduce((a, x) => a + size(x), 0)); reqs.push(calls.length)
  }
  const fails = read(join(dir, `${arm}-turns.jsonl`)).filter((x) => x.phase === 'probe' && x.code !== 0).length
  rows.push({ arm, score: `${judged.reduce((a, x) => a + x.score, 0)}/${judged.length}`, byScenario: Object.fromEntries(Object.entries(byScen).map(([k, [s, n]]) => [k, `${s}/${n}`])),
    maxPromptTok: mean(peak), inputTokPerProbe: mean(total), reqPerProbe: reqs.length ? +(reqs.reduce((a, b) => a + b, 0) / reqs.length).toFixed(1) : null, nonzeroExit: fails })
}
for (const r of rows) console.log(JSON.stringify(r))

// Sum OpenAI relay logs (openai-relay.mjs) into tokens and USD. gpt-6-luna list price per M tokens (pi-ai catalog):
// input 0.1, cached input 0.01, output 0.5. Usage: node openai-cost.mjs <relayLogDir>...
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const P = { input: 0.1, cached: 0.01, output: 0.5 }
for (const dir of process.argv.slice(2)) {
  let req = 0, err = 0, missing = 0, inp = 0, cached = 0, out = 0, reasoning = 0
  const cases = new Set()
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) {
    for (const l of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) {
      const x = JSON.parse(l); req++; cases.add(f)
      if (x.error || x.status >= 400) err++
      if (!x.usage) { missing++; continue }
      const c = x.usage.input_tokens_details?.cached_tokens ?? 0
      inp += x.usage.input_tokens ?? 0; cached += c; out += x.usage.output_tokens ?? 0
      reasoning += x.usage.output_tokens_details?.reasoning_tokens ?? 0
    }
  }
  const usd = ((inp - cached) * P.input + cached * P.cached + out * P.output) / 1e6
  console.log(JSON.stringify({ dir, cases: cases.size, req, err, missingUsage: missing, inputTok: inp, cachedTok: cached, outputTok: out, reasoningTok: reasoning, usd: +usd.toFixed(4), usdPerCase: +(usd / Math.max(1, cases.size)).toFixed(5) }))
}

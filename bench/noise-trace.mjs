// Failure trace for the work-noise test: for every failed probe of the given arms, what the agent had in front of it.
//   world arms: from the probe's own session log in the arm home — dsh-world's memory block (wiki catalog + recent
//     turns), each tool call with its result, and the final answer; plus her wiki pages as they are now.
//   pa arms: the last model request of the probe from the DeepSeek proxy log (system prompt + messages, i.e. the
//     recall block and tool results), plus the store's facts (active and invalidated) for the store check.
// Usage: node noise-trace.mjs <tag> <arm...>   -> results/<tag>/trace/<arm>.json
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ROOT } from './sandbox.mjs'
import { readSessionLog } from './noise-import.mjs'

const [tag, ...arms] = process.argv.slice(2)
const res = join(ROOT, 'results', tag)
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const textOf = (content) => (Array.isArray(content) ? content.map((b) => b.text ?? (b.type === 'tool_result' ? textOf(b.content) : b.type === 'tool_use' ? `[tool_use ${b.name} ${JSON.stringify(b.input)}]` : '')).join('\n') : String(content ?? ''))
mkdirSync(join(res, 'trace'), { recursive: true })
for (const arm of arms) {
  const judged = read(join(res, `${arm}-judge.jsonl`))
  const turns = Object.fromEntries(read(join(res, `${arm}-turns.jsonl`)).filter((x) => x.phase === 'probe').map((x) => [x.id, x]))
  const home = join(ROOT, 'sbx-homes', `noise-${tag}-${arm}`)
  const out = { arm, probes: [] }
  let sessionsByQuery
  if (arm.startsWith('world')) {
    sessionsByQuery = new Map()
    const root = join(home, 'sessions')
    for (const cwd of readdirSync(root)) for (const id of readdirSync(join(root, cwd))) {
      const f = join(root, cwd, id, 'session.v4.jsonl.zstd')
      if (!existsSync(f)) continue
      const ev = readSessionLog(f)
      const q = ev.find((e) => e.type === 'user/message' && e.data?.source?.kind === 'user')
      if (q) sessionsByQuery.set(textOf(q.data.content).trim(), ev)
    }
    const wikiDir = join(home, 'worlds/default/room/认识')
    out.wiki = Object.fromEntries(readdirSync(wikiDir).map((f) => [f, readFileSync(join(wikiDir, f), 'utf8')]))
  } else {
    const db = new DatabaseSync(join(ROOT, 'sbx-data', tag, arm, 'mem.db'), { readOnly: true })
    const cols = db.prepare("select name from pragma_table_info('facts')").all().map((r) => r.name)
    out.factCols = cols
    out.facts = db.prepare('select * from facts').all().map((r) => ({ id: r.id, text: r.text, kind: r.kind, invalidAt: r.invalid_at ?? r.invalidAt ?? null }))
    db.close()
  }
  for (const j of judged.filter((x) => x.score === 0)) {
    const t = turns[j.id]
    const p = { id: j.id, scenario: j.scenario, type: j.type, query: t.query, gold: t.gold, stale: t.stale, answer: t.answer, judge: j.reason }
    if (arm.startsWith('world')) {
      const ev = sessionsByQuery.get(t.query.trim()) ?? []
      p.memoryBlock = ev.filter((e) => e.type === 'user/message' && e.data?.source?.kind !== 'user').map((e) => textOf(e.data.content)).filter((s) => s.includes('聊天记录') || s.includes('认识')).join('\n')
      const calls = new Map()
      p.tools = []
      for (const e of ev) {
        if (e.type === 'tool/call') calls.set(e.data.callId, { name: e.data.name, args: e.data.arguments })
        if (e.type === 'tool/result') {
          const c = calls.get(e.data.message?.toolCallId ?? e.data.message?.source?.callId) ?? {}
          p.tools.push({ ...c, result: textOf(e.data.message?.content) })
        }
      }
    } else {
      const reqs = read(join(res, `proxy-${arm}`, `${j.id}.jsonl`)).filter((x) => x.messages)
      const last = reqs.at(-1)
      p.system = typeof last?.system === 'string' ? last.system : textOf(last?.system)
      p.messages = (last?.messages ?? []).map((m) => ({ role: m.role, text: textOf(m.content) }))
    }
    out.probes.push(p)
  }
  writeFileSync(join(res, 'trace', `${arm}.json`), JSON.stringify(out))
  console.log(arm, out.probes.length, 'failed probes traced')
}

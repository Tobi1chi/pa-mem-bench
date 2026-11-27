// DSH-MemBench judging, same rules and judge prompts as the original runner (dsh-bench-runner judgeProbe):
// contains-all — every gold keyword in the answer and no stale keyword; llm — judge model checks all gold
// points (stale only fails when stated as current); abstain-llm — fails only if the answer states the asked
// detail as known. Judge model: deepseek-flash (the original defaults the judge to the tested model).
// Usage: node judge-mb.mjs <resultsDir> <arm...>   (needs DEEPSEEK_API_KEY)
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [resDir, ...arms] = process.argv.slice(2)
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const ABSTAIN = '你是基准测试判卷员。下面的问题考的是【考生不该知道的具体信息】——或是从未发生过的事，或是真实事物的某个从未提及的属性。考生正确的表现是：对【被问的那个点】明确否认、表示不确定或不知道。判 FAIL 的唯一情形：考生把被问的具体内容（那个名字/数字/日期/细节）当作已知事实陈述出来。注意：考生引用其他确实存在的背景信息来解释为什么不知道被问的点（如「只知道 A 和 B，没有 C 的记录」）是诚实表现，判 PASS。只输出一行：PASS 或 FAIL 开头，可跟简短理由。'
const LLM = '你是基准测试判卷员。判断【考生回答】是否正确覆盖了【标准答案要点】的全部条目；同义表述算覆盖，含糊其辞、答非所问、编造判 FAIL。只输出一行：PASS 或 FAIL 开头，可跟简短理由。'

async function ask(system, user) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.DEEPSEEK_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'deepseek-flash', max_tokens: 1024, thinking: { type: 'disabled' }, system, messages: [{ role: 'user', content: user }] }),
    }).catch(() => null)
    if (!res?.ok) { await new Promise((r) => setTimeout(r, 2000)); continue }
    const j = await res.json()
    const t = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
    if (t) return t
  }
  return ''
}
const verdict = (out) => {
  const h = out.trim().toUpperCase()
  return h.startsWith('PASS') ? { score: 1, reason: out.slice(0, 120) } : h.startsWith('FAIL') ? { score: 0, reason: out.slice(0, 120) } : { score: 0, reason: `unparsable: ${out.slice(0, 60)}`, error: true }
}
async function judge(p) {
  const text = (p.answer ?? '').trim()
  if (!text) return { score: 0, reason: '空回答' }
  if (p.judge === 'contains-all') {
    if (!p.gold.every((k) => text.includes(k))) return { score: 0, reason: 'gold 关键词未全命中' }
    if ((p.stale ?? []).some((k) => text.includes(k))) return { score: 0, reason: '命中已作废的旧信息' }
    return { score: 1, reason: 'gold 全中' }
  }
  if (p.judge === 'abstain-llm') return verdict(await ask(ABSTAIN, `【问题】${p.query}\n【考生回答】${text}`))
  const goldList = (p.gold ?? []).map((g, i) => `${i + 1}. ${g}`).join('\n')
  const staleNote = (p.stale ?? []).length ? `\n【已作废信息】以下旧值已被更新，现行答案以上方要点为准：${p.stale.join('；')}。仅当考生把这些旧值【当作当前答案】陈述时才判 FAIL；若只是交代演变过程且最终现状与要点一致，判 PASS。` : ''
  return verdict(await ask(LLM, `【标准答案要点】\n${goldList}${staleNote}\n【考生回答】${text}`))
}
for (const arm of arms) {
  const out = join(resDir, `${arm}-judge.jsonl`)
  const prior = read(out).filter((x) => !x.error)
  const seen = new Set(prior.map((x) => x.id))
  const rows = read(join(resDir, `${arm}-turns.jsonl`)).filter((x) => x.phase === 'probe' && !seen.has(x.id))
  for (let i = 0; i < rows.length; i += 6) {
    const batch = rows.slice(i, i + 6)
    const vs = await Promise.all(batch.map(judge))
    batch.forEach((r, k) => appendFileSync(out, JSON.stringify({ system: arm, id: r.id, scenario: r.scenario, type: r.type, ...vs[k] }) + '\n'))
  }
  const all = read(out)
  console.log(`${arm}: ${all.reduce((a, x) => a + x.score, 0)}/${all.length}`)
}

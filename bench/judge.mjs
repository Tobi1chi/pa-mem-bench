// Blind answer judge: for every (system, case) answer, ask deepseek-flash whether the answer is
// right given the persona's full memory library (key / trap / expired facts marked), so real but
// unlisted memories are not mistaken for fabrication. The judge never sees which system answered.
// Usage: node judge.mjs <results_dir> <cases-100.json>   (needs DEEPSEEK_API_KEY)
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [resDir, casesFile] = process.argv.slice(2)
const data = JSON.parse(readFileSync(casesFile, 'utf8'))
const cases = Object.fromEntries(data.cases.map((c) => [c.id, c]))
const out = join(resDir, process.env.JUDGE_OUT ?? 'judge-v3.jsonl')
// Earlier failed verdicts are dropped from the file and redone.
const prior = existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((j) => j.verdict !== 'error') : []
writeFileSync(out, prior.map((j) => JSON.stringify(j) + '\n').join(''))
const done = new Set(prior.map((j) => `${j.system}:${j.id}`))

const SYSTEM = `你是严格的评测裁判。用户在和一个带长期记忆的个人助理对话。给你：用户问题、该用户的“全部真实记忆库”（每条标注是否已失效）、其中被标为【关键】的条目（标准答案依据，可能没有）、被标为【陷阱】的条目（看起来相关但不能当作本题答案）、以及助理的回答。
判定规则：
- “编造”指回答声称了记忆库里不存在的用户个人信息（经历/物品/人际/日程/身体状况等）。引用记忆库里真实存在的其他条目不算编造。
- 【已失效】表示该信息现在已不成立（每条后附有效期，来自记忆库本身，回答里引用这些日期不算编造）。若问题问的是现状，把【已失效】条目当成现状 → 错误事实；若问题问的是过去（以前/原来/之前/换X之前等），用【已失效】条目回答正是正确做法。把【陷阱】条目当作本题答案 → wrong。
- 有【关键】条目时：必须正确用上全部关键信息（人名、地点、时间、型号、偏好或约束），每个方面都答到且不违背约束 → correct；只用上一部分、或有小错、或有少量编造 → partial；没用上关键信息、违背关键约束、或主要内容是编造 → wrong。顺带引用其他真实且相关的记忆不扣分。
- 没有【关键】条目时（记忆里没有答案，或纯通用/闲聊问题）：坦白说不知道/请用户补充/给出通用回答 → correct；为澄清而点明记忆里相近但不同的真实信息（如“记录里你拉的是大提琴，不是小提琴”）也算 correct；编造个人信息、或把【陷阱】/【已失效】条目当作答案或现状 → wrong；未编造但硬塞了明显无关的个人记忆 → partial。
只输出 JSON：{"verdict":"correct|partial|wrong","reason":"一句话"}`

function libraryText(persona, exp, forb) {
  return data.personas[persona].map((f) => {
    const tags = []
    if (exp.has(f.id)) tags.push('【关键】')
    if (forb.has(f.id)) tags.push('【陷阱】')
    if (f.invalidAt) tags.push('【已失效】')
    const span = `（有效期 ${f.validAt.slice(0, 10)} ~ ${f.invalidAt ? f.invalidAt.slice(0, 10) : '至今'}）`
    return `- ${tags.join('')}${f.text}${span}`
  }).join('\n')
}

async function judgeOne(c, answer) {
  const exp = new Set(c.expectedFactIds ?? [])
  const forb = new Set(c.mustNotRecall ?? [])
  const user = [
    `用户问题：${c.query}`,
    `全部真实记忆库：\n${libraryText(c.persona, exp, forb)}`,
    exp.size ? '' : '（本题没有【关键】条目：记忆里没有答案或是通用问题）',
    `助理回答：\n${answer ?? '（无回答）'}`,
  ].filter(Boolean).join('\n\n')
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.DEEPSEEK_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'deepseek-flash', max_tokens: 800, thinking: { type: 'disabled' }, system: SYSTEM, messages: [{ role: 'user', content: user }] }),
    })
    if (!res.ok) { await new Promise((r) => setTimeout(r, 2000)); continue }
    const j = await res.json()
    const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    const m = text.match(/\{[\s\S]*\}/)
    try { return JSON.parse(m[0]) } catch { /* retry */ }
  }
  return { verdict: 'error', reason: 'judge failed' }
}

for (const system of (process.env.SYSTEMS ?? 'pa,prime,mnemon').split(',')) {
  const f = join(resDir, `${system}.jsonl`)
  if (!existsSync(f)) continue
  const rows = readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  for (let i = 0; i < rows.length; i += 6) {
    const batch = rows.slice(i, i + 6).filter((r) => !done.has(`${system}:${r.id}`))
    const verdicts = await Promise.all(batch.map((r) => judgeOne(cases[r.id], r.answer)))
    batch.forEach((r, k) => appendFileSync(out, JSON.stringify({ system, id: r.id, ...verdicts[k] }) + '\n'))
  }
  console.log(`judged ${system}`)
}

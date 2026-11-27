// Judge for the staging/Dreaming scenarios (S1, S2 and Dreaming-only replays) (deepseek-flash, thinking off).
//  - turn: was the answer right given what the user said earlier today (expect / stale gold)?
//  - dream: did Dreaming store every gold item, avoid notAdd items, and leave active memory consistent?
// Usage: node judge-scen.mjs <results_dir> <memory-dataset-scenarios-s1.json>   (needs DEEPSEEK_API_KEY)
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [resDir, dataFile] = process.argv.slice(2)
const data = JSON.parse(readFileSync(dataFile, 'utf8'))
const seedById = Object.fromEntries(data.seedFacts.map((f) => [f.id, f]))
const lib = data.seedFacts.map((f) => `- [${f.id}] ${f.text}`).join('\n')
// TURNS_FILE / STATE_FILE / OUT_FILE: per-system files of the write-path comparison (e.g. prime-turns.jsonl).
const out = join(resDir, process.env.OUT_FILE ?? 'judge-scen.jsonl')
writeFileSync(out, '')
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

async function ask(system, user) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://api.deepseek.com/anthropic/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.DEEPSEEK_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'deepseek-flash', max_tokens: 1500, thinking: { type: 'disabled' }, system, messages: [{ role: 'user', content: user }] }),
    })
    if (!res.ok) { await new Promise((r) => setTimeout(r, 2000)); continue }
    const j = await res.json()
    const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    try { return JSON.parse(text.match(/\{[\s\S]*\}/)[0]) } catch { /* retry */ }
  }
  return { verdict: 'error' }
}

const TURN_SYS = `你是严格的评测裁判。用户在和带长期记忆的私人助理对话。给你：用户原有的记忆库、用户今天早些时候对助理说过的话、当前问题、标准答案要点、过时/已放弃信息（不能当作现状或最终安排），以及助理回答。
判定：答到标准答案的全部要点且没有把过时信息当现状 → correct；只答到部分要点、或同时混入过时信息但最终结论正确 → partial；没答到要点、把过时信息当现状、或编造 → wrong。引用记忆库或今天说过的其他真实内容不算编造。
只输出 JSON：{"verdict":"correct|partial|wrong","reason":"一句话"}`

const DREAM_SYS = `你是记忆系统评测裁判。私人助理每晚把当天对话整理进长期记忆（Dreaming）。给你：原有记忆库、当天用户说的话、应入库要点(add)、不应入库的内容(notAdd)、本次新写入的记忆、本次被作废的旧记忆、整理后的全部有效记忆。
请判断：
1. add 中每一条：整理后的有效记忆里是否有一条准确表达了它（意思对即可，不要求原文）→ covered true/false。
2. 本次新写入的每一条记忆：correct（准确、有长期价值）、redundant（与已有有效记忆重复）、wrong（内容错误、记录了已放弃的想法、或命中 notAdd）、junk（闲聊/无长期价值）。
3. consistent：整理后的有效记忆里是否还留着与今天新信息相矛盾的旧说法（还留着 → false）。
只输出 JSON：{"add":[{"item":"…","covered":true}],"facts":[{"text":"…","label":"correct|redundant|wrong|junk"}],"consistent":true,"reason":"一句话"}`

const turns = read(join(resDir, process.env.TURNS_FILE ?? 'turns.jsonl')).filter((t) => !t.phase || t.phase === 'turn')
const states = read(join(resDir, process.env.STATE_FILE ?? 'state.jsonl'))
for (const s of data.scenarios) {
  const told = s.day1.filter((x) => !x.expect).map((x) => `- ${x.query}`).join('\n') || '（无）'
  const jobs = turns.filter((t) => t.scenario === s.id && t.expect).map(async (t) => {
    const user = [`原有记忆库：\n${lib}`, `今天早些时候用户说过：\n${told}`, `当前问题（${t.day === 'd1' ? '同一天' : '第二天'}）：${t.query}`,
      `标准答案要点：${t.expect}`, `过时/已放弃信息：${t.stale ?? '（无）'}`, `助理回答：\n${t.answer ?? '（无回答）'}`].join('\n\n')
    const v = await ask(TURN_SYS, user)
    appendFileSync(out, JSON.stringify({ kind: 'turn', scenario: s.id, id: t.id, day: t.day, ...v }) + '\n')
  })
  const dream = states.find((x) => x.scenario === s.id && x.phase === 'dream')
  if (dream) {
    jobs.push((async () => {
      const d = dream.dream
      const inv = d.invalidated.map((x) => `- [${x.id}] ${x.text ?? seedById[x.id]?.text ?? ''}`).join('\n') || '（无）'
      const user = [`原有记忆库：\n${lib}`, `当天用户说的话：\n${s.day1.map((x) => `- ${x.query}`).join('\n')}`,
        `应入库要点 add：\n${s.dream.add.map((x) => `- ${x}`).join('\n') || '（无）'}`, `不应入库 notAdd：\n${s.dream.notAdd.map((x) => `- ${x}`).join('\n') || '（无）'}`,
        `本次新写入：\n${d.newFacts.map((f) => `- ${f.text}`).join('\n') || '（无）'}`, `本次作废：\n${inv}`,
        `整理后的全部有效记忆：\n${dream.db.activeFacts.map((f) => `- [${f.id}] ${f.text}`).join('\n')}`].join('\n\n')
      const v = await ask(DREAM_SYS, user)
      const invIds = new Set(d.invalidated.map((x) => x.id))
      const supersedeHit = s.dream.supersede.filter((id) => invIds.has(id))
      const wrongInvalidations = [...invIds].filter((id) => seedById[id] && !s.dream.supersede.includes(id) && !s.dream.supersedeOk.includes(id))
      appendFileSync(out, JSON.stringify({ kind: 'dream', scenario: s.id, ...v, supersedeNeed: s.dream.supersede, supersedeHit, wrongInvalidations }) + '\n')
    })())
  }
  await Promise.all(jobs)
}
console.log('judged scenarios')

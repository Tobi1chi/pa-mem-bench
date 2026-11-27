// Longitudinal stress: 60 simulated days on core + 500 stream facts. Each day the user's messages go through
// the same path as the bench plugin (staging note + day log), then one real nightly Dreaming run (qwen3.7-flash).
// Checkpoints after days 14/29/44/59 measure, against token-level truth from generate-stress.py:
//   updates   — the new value is stored, no active fact still states only the old value, recall returns the new one;
//   exceptions — the habit fact survives a one-off exception;
//   news      — new people/things are stored and recallable;
//   hygiene   — small talk stored, near-duplicate facts, wrong invalidations of facts nobody changed, store growth.
// Usage: node stress-days.ts <stress-data.json> <outDir>   env as stress-scale.ts
import { mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { PaMemory, createBailianChatLlm } from "../pa-bundle/pa-memory/index.ts";
import { makeDeps } from "./stress-scale.ts";

const [dataFile, outDir] = process.argv.slice(2);
const data = JSON.parse(readFileSync(dataFile, "utf8"));
mkdirSync(outDir, { recursive: true });
const dbPath = join(outDir, "days.db");
rmSync(dbPath, { force: true });
const deps = makeDeps();
const mem = new PaMemory({ dbPath, ...deps });
const llm = createBailianChatLlm({ apiKey: process.env.BAILIAN_API_KEY!, model: process.env.PA_CHAT_MODEL ?? "qwen3.7-flash", enableThinking: false });
for (const f of [...data.core, ...data.stream.slice(0, data.daysBase.streamCount)]) mem.addFact(f);
await mem.syncEmbeddings();
const seedIds = new Set(mem.listActiveFacts().map((f: any) => f.id));
// seed facts a chain update may legitimately close
const CHAIN_SEED: Record<string, string[]> = { phone: ["K22"], lego: ["K13"], boss: ["K16"], wed: ["K12"], dance: ["K14"], net: ["K25"],
  maid: ["K28"], vet: ["K30"], exam: ["K36"], home: ["K01"], carins: ["K38"] };
const log = (x: unknown) => appendFileSync(join(outDir, "days.jsonl"), JSON.stringify(x) + "\n");
rmSync(join(outDir, "days.jsonl"), { force: true });
const hasAll = (t: string, toks: string[]) => toks.every((k) => t.includes(k));
const cos = (a: Float32Array, b: Float32Array) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i] } return d / Math.sqrt(x * y) };
const wrongInv: Array<{ day: number; id: string; text: string }> = [];

async function checkpoint(day: number) {
  const active = mem.listActiveFacts();
  const texts = active.map((f: any) => f.text as string);
  const created = active.filter((f: any) => !seedIds.has(f.id));
  const res: any = { day, active: active.length, created: created.length, updates: [], exceptions: [], news: [] };
  for (const u of data.updates.filter((u: any) => u.day <= day)) {
    const stored = texts.some((t) => hasAll(t, u.newTokens));
    const staleActive = texts.filter((t) => u.oldTokens.some((o: string) => t.includes(o)) && !u.newTokens.some((n: string) => t.includes(n)));
    const hits = (await mem.recall(u.probe, { limit: 5 }).catch(() => [])).map((h: any) => h.fact.text as string);
    res.updates.push({ chain: u.chain, stored, staleActive, recallNew: hits.some((t) => hasAll(t, u.newTokens)),
      recallStale: hits.some((t) => u.oldTokens.some((o: string) => t.includes(o)) && !u.newTokens.some((n: string) => t.includes(n))) });
  }
  for (const e of data.exceptions.filter((e: any) => e.day <= day)) {
    const hits = (await mem.recall(e.probe, { limit: 5 }).catch(() => [])).map((h: any) => h.fact.text as string);
    res.exceptions.push({ habit: e.habit, kept: texts.some((t) => hasAll(t, e.keepTokens)), recallHabit: hits.some((t) => hasAll(t, e.keepTokens)) });
  }
  for (const n of data.news.filter((n: any) => n.day <= day)) {
    const hits = (await mem.recall(n.probe, { limit: 5 }).catch(() => [])).map((h: any) => h.fact.text as string);
    res.news.push({ tokens: n.tokens, stored: texts.some((t) => hasAll(t, n.tokens)), recall: hits.some((t) => hasAll(t, n.tokens)) });
  }
  res.smalltalkStored = created.filter((f: any) => data.smalltalk.some((s: string) => f.text.includes(s.replace(/[，。！]/g, "").slice(0, 4)))).map((f: any) => f.text);
  // near-duplicates: created facts whose closest other active fact is almost the same text
  const vecs = await deps.embedder.embed(texts);
  const idx = new Map(active.map((f: any, i: number) => [f.id, i]));
  res.nearDup = [];
  for (const f of created) {
    const i = idx.get(f.id)!;
    let best = -1, bj = -1;
    for (let j = 0; j < texts.length; j++) if (j !== i) { const s = cos(vecs[i], vecs[j]); if (s > best) { best = s; bj = j } }
    if (best >= 0.93) res.nearDup.push({ a: f.text, b: texts[bj], cos: +best.toFixed(3) });
  }
  res.wrongInvalidations = [...wrongInv];
  log({ kind: "checkpoint", ...res });
  const u = res.updates, e = res.exceptions, n = res.news;
  console.log(`day ${day}: active=${res.active} created=${res.created} | updates stored ${u.filter((x: any) => x.stored).length}/${u.length} staleActive ${u.filter((x: any) => x.staleActive.length).length} recallNew ${u.filter((x: any) => x.recallNew).length} recallStale ${u.filter((x: any) => x.recallStale).length}`
    + ` | habits kept ${e.filter((x: any) => x.kept).length}/${e.length} | news stored ${n.filter((x: any) => x.stored).length}/${n.length} recall ${n.filter((x: any) => x.recall).length}`
    + ` | smalltalk ${res.smalltalkStored.length} nearDup ${res.nearDup.length} wrongInv ${wrongInv.length}`);
}

const updatedChains = new Set<string>();
for (const d of data.days) {
  const entries: any[] = [];
  d.messages.forEach((m: any, j: number) => {
    const ts = new Date(`${d.date}T${String(9 + Math.floor(j * 2)).padStart(2, "0")}:${String((j * 17) % 60).padStart(2, "0")}:00+08:00`).toISOString();
    const sid = `d${d.day}-s${j}`;
    mem.addStagingNote({ sessionId: sid, text: m.user, trust: "user", ts, source: `dsh:${sid}` });
    entries.push({ id: `${sid}:u`, ts, role: "user", source: `dsh:${sid}`, trust: "user", text: m.user });
    entries.push({ id: `${sid}:a`, ts, role: "assistant", source: `dsh:${sid}`, trust: "system", text: m.assistant });
  });
  for (const u of data.updates) if (u.day === d.day) updatedChains.add(u.chain);
  const allowed = new Set([...updatedChains].flatMap((c) => CHAIN_SEED[c] ?? []));
  const t0 = Date.now();
  const r = await mem.runDreaming(entries, llm, new Date(`${d.date}T23:30:00+08:00`), { clearStaging: true, timeZone: "Asia/Shanghai" })
    .catch((err: unknown) => ({ status: "failed", error: String(err), newFacts: [], invalidatedFactIds: [] } as any));
  await mem.syncEmbeddings();
  for (const id of r.invalidatedFactIds) if (seedIds.has(id) && !allowed.has(id)) wrongInv.push({ day: d.day, id, text: mem.getFact(id)?.text ?? "" });
  log({ kind: "dream", day: d.day, status: r.status, error: r.error, ms: Date.now() - t0, messages: d.messages.map((m: any) => m.user),
    newFacts: r.newFacts.map((f: any) => f.text), invalidated: r.invalidatedFactIds.map((id: string) => ({ id, text: mem.getFact(id)?.text })),
    rejected: r.rejectedInvalidations ?? [] });
  if ([14, 29, 44, 59].includes(d.day)) await checkpoint(d.day);
}
mem.close();
console.log("done");

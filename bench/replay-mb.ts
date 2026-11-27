// Diagnostic for the DSH-MemBench port: does pa's nightly Dreaming keep the facts in dense teaching messages?
// For every scenario, rebuild the day log from the pa arm's teach turns (user text + assistant reply, same
// shape as the bench plugin writes), run one real Dreaming on a fresh empty store, and keep the facts.
// Then deepseek-flash checks, per probe with gold points, whether the stored facts alone support all points
// (YES / PARTIAL / NO). Read-side effects are excluded: this measures only what the write path kept.
// Usage: node replay-mb.ts <results/mb> <outFile> <chatModel>   env: BAILIAN_API_KEY, DEEPSEEK_API_KEY, PA_EMBED_URL
import { appendFileSync, existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { PaMemory, createBailianChatLlm, createBailianEmbedder } from "../pa-bundle/pa-memory/index.ts";

const [resDir, outFile, model] = process.argv.slice(2);
const rd = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const turns = rd(join(resDir, "pa-turns.jsonl")).filter((t: any) => t.phase === "teach");
const scDir = join(import.meta.dirname, "membench", "scenarios");
const scenarios = readdirSync(scDir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(scDir, f), "utf8")));
const done = new Set(rd(outFile).map((x: any) => x.scenario));
const llm = createBailianChatLlm({ apiKey: process.env.BAILIAN_API_KEY!, model, enableThinking: false });

async function check(facts: string[], q: string, gold: string[]): Promise<string> {
  const user = `【记忆库条目】\n${facts.map((f, i) => `${i + 1}. ${f}`).join("\n") || "（空）"}\n\n【问题】${q}\n【标准答案要点】\n${gold.map((g, i) => `${i + 1}. ${g}`).join("\n")}`;
  for (let a = 0; a < 3; a++) {
    const res = await fetch("https://api.deepseek.com/anthropic/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.DEEPSEEK_API_KEY!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "deepseek-flash", max_tokens: 200, thinking: { type: "disabled" },
        system: "你检查一个记忆库是否保存了回答问题所需的信息。只看给出的记忆条目，判断能否仅凭它们推出【标准答案要点】的全部条目（同义表述算）。全部能推出输出 YES，只能推出一部分输出 PARTIAL，都推不出输出 NO。只输出这一个词。",
        messages: [{ role: "user", content: user }] }),
    }).catch(() => null);
    if (!res?.ok) { await new Promise((r) => setTimeout(r, 2000)); continue; }
    const j: any = await res.json();
    const t = (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim().toUpperCase();
    const v = ["YES", "PARTIAL", "NO"].find((x) => t.startsWith(x));
    if (v) return v;
  }
  return "ERROR";
}

const ended = new Set(rd(join(resDir, "pa-turns.jsonl")).filter((t: any) => t.phase === "dream").map((t: any) => t.scenario));
for (const sc of scenarios.filter((s: any) => !done.has(s.id) && ended.has(s.id))) {
  const dbPath = join("/tmp", `replay-${model}-${sc.id}.db`);
  for (const s of ["", "-wal", "-shm"]) rmSync(dbPath + s, { force: true });
  const mem = new PaMemory({ dbPath, embedder: createBailianEmbedder({ apiKey: "local", model: process.env.PA_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.PA_EMBED_URL }) });
  const entries: any[] = [];
  for (const t of turns.filter((t: any) => t.scenario === sc.id)) {
    const ts = new Date(t.t).toISOString();
    entries.push({ id: `${t.id}:u`, ts, role: "user", source: `dsh:${t.id}`, trust: "user", text: t.query });
    if (t.answer) entries.push({ id: `${t.id}:a`, ts, role: "assistant", source: `dsh:${t.id}`, trust: "system", text: t.answer });
  }
  const t0 = Date.now();
  const r: any = await mem.runDreaming(entries, llm, new Date(), { clearStaging: true, timeZone: "Asia/Shanghai" }).catch((e: unknown) => ({ status: "failed", error: String(e), newFacts: [] }));
  const facts = mem.listActiveFacts().map((f: any) => f.text as string);
  mem.close();
  const probes = sc.probes.filter((p: any) => p.gold?.length);
  const verdicts = await Promise.all(probes.map((p: any) => check(facts, p.q, p.gold)));
  appendFileSync(outFile, JSON.stringify({ scenario: sc.id, model, status: r.status, error: r.error, ms: Date.now() - t0,
    teachMsgs: entries.filter((e) => e.role === "user").length, userChars: entries.filter((e) => e.role === "user").reduce((a, e) => a + e.text.length, 0),
    facts, probes: probes.map((p: any, i: number) => ({ type: p.type, q: p.q, gold: p.gold, kept: verdicts[i] })) }) + "\n");
  console.log(`${model} ${sc.id} ${r.status} facts=${facts.length} kept=${verdicts.filter((v) => v === "YES").length}/${probes.length} partial=${verdicts.filter((v) => v === "PARTIAL").length}`);
}

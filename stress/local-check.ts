// Calibrate the local Qwen3 0.6B embedder/reranker against Bailian on the dev40 tuning set (never a hold-out):
// 1) vector recall@5/@10 of gold facts, cloud vs local embeddings;
// 2) rerank score distributions for gold vs non-gold candidates (pa's thresholds 0.35/0.38/0.54 were tuned on Bailian);
// 3) the chat model name answers.
// Usage: node local-check.ts <cases-dev40.json>   env: BAILIAN_API_KEY, LOCAL_EMBED_URL, LOCAL_RERANK_URL, LOCAL_RERANK_MODEL, CHAT_MODEL;
//   SKIP_EMBED=1 / SKIP_CHAT=1 run only the rerank part
import { readFileSync } from "node:fs";
import { createBailianChatLlm, createBailianEmbedder, createBailianReranker, DEFAULT_RERANK_INSTRUCT } from "../pa-bundle/pa-memory/bailian.ts";

const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
const facts: Array<{ id: string; text: string; invalidAt: string | null }> = data.personas.v3.filter((f: any) => !f.invalidAt);
const cases = data.cases.filter((c: any) => (c.expectedFactIds ?? []).length > 0);
const key = process.env.BAILIAN_API_KEY!;
const cloudE = createBailianEmbedder({ apiKey: key });
const localE = createBailianEmbedder({ apiKey: "local", model: process.env.LOCAL_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.LOCAL_EMBED_URL });
const cloudR = createBailianReranker({ apiKey: key });
const localR = createBailianReranker({ apiKey: "local", model: process.env.LOCAL_RERANK_MODEL ?? "qwen3-reranker:0.6b-q8_0", endpoint: process.env.LOCAL_RERANK_URL });
const cos = (a: Float32Array, b: Float32Array) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i] } return d / Math.sqrt(x * y) };

for (const [name, E] of (process.env.SKIP_EMBED === "1" ? [] : [["cloud", cloudE], ["local", localE]]) as Array<[string, typeof cloudE]>) {
  const t0 = Date.now();
  const fv = await E.embed(facts.map((f) => f.text));
  // Qwen3-Embedding is trained with an instruction prefix on queries; LOCAL_QUERY_INSTRUCT=1 adds it for the local model.
  const qi = name === "local" && process.env.LOCAL_QUERY_INSTRUCT === "1" ? "Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: " : "";
  const qv = await E.embed(cases.map((c: any) => qi + c.query));
  let r5 = 0, r10 = 0, n = 0;
  const gcos: number[] = [], ocos: number[] = [];
  cases.forEach((c: any, i: number) => {
    facts.forEach((f, j) => (c.expectedFactIds.includes(f.id) ? gcos : ocos).push(cos(qv[i], fv[j])));
    const ranked = facts.map((f, j) => ({ id: f.id, s: cos(qv[i], fv[j]) })).sort((a, b) => b.s - a.s).map((x) => x.id);
    for (const g of c.expectedFactIds) { n++; if (ranked.slice(0, 5).includes(g)) r5++; if (ranked.slice(0, 10).includes(g)) r10++ }
  });
  console.log(`${name}${qi ? "+instruct" : ""} embed dim=${fv[0].length} recall@5=${(r5 / n).toFixed(3)} @10=${(r10 / n).toFixed(3)} (${n} gold, ${facts.length} facts, ${Date.now() - t0}ms)`);
  const pq = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))].toFixed(3);
  console.log(`  cosine gold p10/p25/p50=${pq(gcos, .1)}/${pq(gcos, .25)}/${pq(gcos, .5)} other p50/p90/p99=${pq(ocos, .5)}/${pq(ocos, .9)}/${pq(ocos, .99)} gold>=0.32: ${(gcos.filter((x) => x >= 0.32).length / gcos.length).toFixed(2)} other>=0.32: ${(ocos.filter((x) => x >= 0.32).length / ocos.length).toFixed(3)}`);
}
// rerank: candidates = gold + 9 lexically/vector-near non-gold (top by cloud embedding)
const fv = await cloudE.embed(facts.map((f) => f.text));
const qv = await cloudE.embed(cases.map((c: any) => c.query));
// local+instr: llama-server ignores the "instruct" field, so the instruction goes into the query in Qwen3-Reranker's own format
const localRI = { rerank: (q: string, d: string[]) => localR.rerank(`${DEFAULT_RERANK_INSTRUCT}\n<Query>: ${q}`, d) };
const arms = [["cloud", cloudR], ["local", localR], ["local+instr", localRI]] as const;
const stat: Record<string, { gold: number[]; other: number[]; ms: number; auc: number[]; top3: number; g: number }> = Object.fromEntries(arms.map(([n]) => [n, { gold: [], other: [], ms: 0, auc: [], top3: 0, g: 0 }]));
for (const [i, c] of cases.entries()) {
  const near = facts.map((f, j) => ({ f, s: cos(qv[i], fv[j]) })).sort((a, b) => b.s - a.s).slice(0, 12).map((x) => x.f);
  const cand = [...new Map([...facts.filter((f) => c.expectedFactIds.includes(f.id)), ...near].map((f) => [f.id, f])).values()].slice(0, 14);
  for (const [name, R] of arms) {
    const t0 = Date.now();
    const res = await R.rerank(c.query, cand.map((f) => f.text));
    const st = stat[name];
    st.ms += Date.now() - t0;
    const gs: number[] = [], os: number[] = [];
    for (const r of res) (c.expectedFactIds.includes(cand[r.index].id) ? gs : os).push(r.score);
    st.gold.push(...gs); st.other.push(...os);
    // per-query AUC: share of (gold, other) pairs ranked right; top3: gold facts within the first 3
    if (gs.length && os.length) st.auc.push(gs.reduce((a, g) => a + os.filter((o) => g > o).length, 0) / (gs.length * os.length));
    const order = [...res].sort((a, b) => b.score - a.score).map((r) => cand[r.index].id);
    for (const gid of c.expectedFactIds) { st.g++; if (order.slice(0, 3).includes(gid)) st.top3++; }
  }
}
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] };
for (const [name, s] of Object.entries(stat)) {
  const at = (t: number) => `gold>=${t}: ${(s.gold.filter((x) => x >= t).length / s.gold.length).toFixed(2)} other>=${t}: ${(s.other.filter((x) => x >= t).length / s.other.length).toFixed(2)}`;
  console.log(`${name} AUC ${(s.auc.reduce((a, b) => a + b, 0) / s.auc.length).toFixed(3)} gold-in-top3 ${(s.top3 / s.g).toFixed(3)}`);
  console.log(`${name} rerank gold p10/p50/p90=${q(s.gold, .1).toFixed(3)}/${q(s.gold, .5).toFixed(3)}/${q(s.gold, .9).toFixed(3)} other p50/p90/p99=${q(s.other, .5).toFixed(3)}/${q(s.other, .9).toFixed(3)}/${q(s.other, .99).toFixed(3)} | ${at(0.38)} | ${at(0.54)} | avg ${Math.round(s.ms / cases.length)}ms/query`);
}
if (process.env.SKIP_CHAT === "1") process.exit(0);
const llm = createBailianChatLlm({ apiKey: key, model: process.env.CHAT_MODEL ?? "qwen3.7-flash" });
const t0 = Date.now();
const out = await llm.complete({ system: "你是测试助手", user: "只回复两个字：收到" }).catch((e: unknown) => `ERR ${String(e).slice(0, 200)}`);
console.log(`chat ${process.env.CHAT_MODEL ?? "qwen3.7-flash"}: ${JSON.stringify(out).slice(0, 120)} ${Date.now() - t0}ms`);

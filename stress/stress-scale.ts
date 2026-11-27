// Scale stress: same 57 probes against stores of growing size (core + first N stream facts).
// Per probe: the pre-step recall (what gets injected, limit 5) and the deep search tool path (limit 12).
// Setup: local Qwen3-Embedding-0.6B with query instruction, Bailian qwen3-rerank, qwen3.7-flash planner.
// Usage: node stress-scale.ts <stress-data.json> <outDir> [scales=0,500,2000,5000]
//   env: BAILIAN_API_KEY, LOCAL_EMBED_URL, PA_CHAT_MODEL (default qwen3.7-flash), RERANK_URL / RERANK_MODEL (self-hosted reranker)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PaMemory, createBailianEmbedder, createBailianQueryPlanner, createBailianReranker } from "../pa-bundle/pa-memory/index.ts";

export const QUERY_INSTRUCT = "Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: ";
export function makeDeps() {
  const apiKey = process.env.BAILIAN_API_KEY!;
  return {
    embedder: createBailianEmbedder({ apiKey: "local", model: process.env.LOCAL_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.LOCAL_EMBED_URL, queryInstruct: QUERY_INSTRUCT }),
    // RERANK_URL / RERANK_MODEL switch to a self-hosted reranker with the same API (e.g. llama-server --reranking)
    reranker: process.env.RERANK_URL
      ? createBailianReranker({ apiKey: "local", model: process.env.RERANK_MODEL ?? "qwen3-reranker:4b-q8_0", endpoint: process.env.RERANK_URL })
      : createBailianReranker({ apiKey, model: "qwen3-rerank" }),
    planner: createBailianQueryPlanner({ apiKey, enableThinking: false, model: process.env.PA_CHAT_MODEL ?? "qwen3.7-flash" }),
    maxStaticEntities: 400,
  };
}

const main = async () => {
  const [dataFile, outDir, scalesArg] = process.argv.slice(2);
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  const scales = (scalesArg ?? "0,500,2000,5000").split(",").map(Number);
  mkdirSync(outDir, { recursive: true });
  const pq = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))];
  for (const n of scales) {
    const dbPath = join(outDir, `scale-${n}.db`);
    rmSync(dbPath, { force: true });
    const mem = new PaMemory({ dbPath, ...makeDeps() });
    const facts = [...data.core, ...data.stream.slice(0, n)];
    let t0 = Date.now();
    for (const f of facts) mem.addFact(f);
    const tAdd = Date.now() - t0;
    t0 = Date.now();
    const embedded = await mem.syncEmbeddings();
    const tEmb = Date.now() - t0;
    const rows = [];
    for (const p of data.probes) {
      t0 = Date.now();
      const rec = await mem.recall(p.query, { limit: 5 }).catch((e: unknown) => { console.error("recall", p.id, String(e)); return []; });
      const recMs = Date.now() - t0;
      t0 = Date.now();
      const deep = await mem.deepSearch({ query: p.query, limit: 12 }).catch((e: unknown) => { console.error("deep", p.id, String(e)); return []; });
      const deepMs = Date.now() - t0;
      const ids = (hs: any[]) => hs.map((h) => h.fact.id);
      const ri = ids(rec), di = ids(deep);
      rows.push({
        id: p.id, subtype: p.subtype, recMs, deepMs, recN: ri.length, deepN: di.length,
        recAll: p.gold.length ? p.gold.every((g: string) => ri.includes(g)) : null,
        recFrac: p.gold.length ? p.gold.filter((g: string) => ri.includes(g)).length / p.gold.length : null,
        deepAll: p.gold.length ? p.gold.every((g: string) => di.includes(g)) : null,
        deepFrac: p.gold.length ? p.gold.filter((g: string) => di.includes(g)).length / p.gold.length : null,
        recStale: p.stale.filter((s: string) => ri.includes(s)).length, deepStale: p.stale.filter((s: string) => di.includes(s)).length,
        recStream: ri.filter((x: string) => x.startsWith("S")).length,
        rec: ri, deep: di,
      });
    }
    mem.close();
    const pos = rows.filter((r) => r.recAll !== null);
    const neg = rows.filter((r) => r.recAll === null);
    const bySub: Record<string, { n: number; recAll: number; deepAll: number }> = {};
    for (const r of pos) {
      bySub[r.subtype] ??= { n: 0, recAll: 0, deepAll: 0 };
      bySub[r.subtype].n++; bySub[r.subtype].recAll += r.recAll ? 1 : 0; bySub[r.subtype].deepAll += r.deepAll ? 1 : 0;
    }
    const summary = {
      scale: n, facts: facts.length, embedded, addMs: tAdd, embedMs: tEmb,
      recallAll: `${pos.filter((r) => r.recAll).length}/${pos.length}`, deepAll: `${pos.filter((r) => r.deepAll).length}/${pos.length}`,
      recallFrac: +(pos.reduce((a, r) => a + r.recFrac!, 0) / pos.length).toFixed(3), deepFrac: +(pos.reduce((a, r) => a + r.deepFrac!, 0) / pos.length).toFixed(3),
      staleInRecall: rows.reduce((a, r) => a + r.recStale, 0), staleInDeep: rows.reduce((a, r) => a + r.deepStale, 0),
      abstainEmptyRecall: `${neg.filter((r) => r.recN === 0).length}/${neg.length}`, abstainRecallAvgHits: +(neg.reduce((a, r) => a + r.recN, 0) / neg.length).toFixed(2),
      streamInRecallAvg: +(rows.reduce((a, r) => a + r.recStream, 0) / rows.length).toFixed(2),
      recMsP50: pq(rows.map((r) => r.recMs), .5), recMsP95: pq(rows.map((r) => r.recMs), .95),
      deepMsP50: pq(rows.map((r) => r.deepMs), .5), deepMsP95: pq(rows.map((r) => r.deepMs), .95),
      bySub,
    };
    console.log(JSON.stringify(summary));
    writeFileSync(join(outDir, `scale-${n}.json`), JSON.stringify({ summary, rows }, null, 1));
  }
};
if (import.meta.main ?? process.argv[1]?.endsWith("stress-scale.ts")) await main();

// Recall diagnostic: for each query, the planner's plan and the planned hits, plus the single-shot hybrid+rerank
// path, on a COPY of a bench store with the bench plugin's own setup (local embedder, Bailian planner + reranker).
// Usage: node recall-diag.ts <mem.db> <query>...   env: BAILIAN_API_KEY (or PA_BAILIAN_BASE relay), PA_EMBED_*, PA_CHAT_MODEL
import { copyFileSync, existsSync } from "node:fs";
import { PaMemory, createBailianEmbedder, createBailianQueryPlanner, createBailianReranker } from "../pa-bundle/pa-memory/index.ts";

const [src, ...queries] = process.argv.slice(2);
const db = `/tmp/recall-diag-${process.pid}.db`;
copyFileSync(src!, db);
for (const ext of ["-wal", "-shm"]) if (existsSync(src + ext)) copyFileSync(src + ext, db + ext);
const apiKey = process.env.BAILIAN_API_KEY ?? "dummy";
const base = process.env.PA_BAILIAN_BASE?.replace(/\/$/, "");
const ep = (p: string) => (base ? `${base}${p}` : undefined);
const degrades: string[] = [];
const mem = new PaMemory({
  dbPath: db,
  embedder: createBailianEmbedder({ apiKey: "local", model: process.env.PA_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.PA_EMBED_URL!, queryInstruct: process.env.PA_EMBED_INSTRUCT || undefined }),
  reranker: createBailianReranker({ apiKey, model: "qwen3-rerank", endpoint: ep("/compatible-api/v1/reranks") }),
  planner: createBailianQueryPlanner({ apiKey, enableThinking: false, endpoint: ep("/compatible-mode/v1/chat/completions"), model: process.env.PA_CHAT_MODEL || undefined }),
  maxStaticEntities: 400,
  onDegrade: (what: string, err: unknown) => degrades.push(`${what}: ${String(err).slice(0, 160)}`),
} as never);
const short = (h: any) => ({ text: h.fact.text.slice(0, 60), via: h.via, score: +(h.score ?? 0).toFixed(3), r: h.rerankScore == null ? null : +h.rerankScore.toFixed(3), v: h.vectorScore == null ? null : +h.vectorScore.toFixed(3), lex: h.lexicalScore });
for (const q of queries) {
  degrades.length = 0;
  const { plan, hits } = await mem.recallWithPlan(q, { limit: 5 });
  const single = await mem.recall(q, { limit: 5, mode: "hybrid_rerank", rerankThreshold: 0 });
  console.log(JSON.stringify({ q, plan, planned: hits.map(short), singleShotNoFloor: single.map(short), degrades }, null, 1));
}
mem.close();

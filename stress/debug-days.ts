// Why do some stored Dreaming facts miss the top-5 recall? Print recall / deep hits for given probes on days.db.
import { PaMemory } from "../pa-bundle/pa-memory/index.ts";
import { makeDeps } from "./stress-scale.ts";
const [db, ...qs] = process.argv.slice(2);
const mem = new PaMemory({ dbPath: db, ...makeDeps() });
for (const q of qs) {
  const wp = await mem.recallWithPlan(q, { limit: 5 });
  console.log(`\n## plan ${JSON.stringify(wp.plan)}`);
  const ss = await mem.recall(q, { limit: 5, mode: "hybrid_rerank" } as any);
  console.log(` single-shot: ${ss.map((h: any) => `${h.fact.id}:${h.fact.text.slice(0, 20)}(${JSON.stringify(h.scores ?? h.score)})`).join(" | ")}`);
  const r = wp.hits;
  const d = await mem.deepSearch({ query: q, limit: 8 });
  console.log(`\n## ${q}\n recall: ${r.map((h: any) => `${h.fact.id}:${h.fact.text.slice(0, 28)}(${(h.score ?? 0).toFixed?.(2)})`).join(" | ")}\n deep: ${d.map((h: any) => `${h.fact.id}:${h.fact.text.slice(0, 28)}`).join(" | ")}`);
}
mem.close();

/**
 * Head-to-head showdown on the 30-case Hard Multi-Direction & Trap Dataset:
 *   1) lexical
 *   2) hybrid_rerank         (single-shot + 1-hop fix)
 *   3) planned_hybrid_rerank (qwen3.8-flash query planner -> batch embed -> parallel per-direction qwen3-rerank)
 *
 * Usage:
 *   BAILIAN_API_KEY=... node inproc/run-hard-pk.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  createBailianEmbedder,
  createBailianQueryPlanner,
  createBailianReranker,
  PaMemory,
  type NewFactInput,
  type QueryPlan,
} from "../pa-bundle/pa-memory/index.ts";

interface HardCase {
  id: string;
  category: string;
  query: string;
  expectedFactIds: string[];
  mustNotRecall?: string[];
  maxAllowedRecalls?: number;
  notes?: string;
}

const seedDataset = JSON.parse(readFileSync(resolve("datasets/memory-dataset-v2-100.json"), "utf8")) as {
  seedFacts: NewFactInput[];
};
const hardDataset = JSON.parse(readFileSync(resolve("datasets/hard-multi-direction-30.json"), "utf8")) as {
  cases: HardCase[];
};

const apiKey = process.env.BAILIAN_API_KEY;
if (!apiKey) {
  console.error("Missing BAILIAN_API_KEY");
  process.exit(1);
}

const embedder = createBailianEmbedder({ apiKey, model: "text-embedding-v4", dimensions: 1024 });
const reranker = createBailianReranker({ apiKey, model: "qwen3-rerank" });

// Share embedding cache across instances so we embed the 60 seed facts only once
const embCache = new Map<string, Float32Array>();
const cachedEmbedder = {
  model: embedder.model,
  async embed(texts: string[]): Promise<Float32Array[]> {
    const out: Float32Array[] = new Array(texts.length);
    const missIdx: number[] = [];
    const missTxt: string[] = [];
    for (let i = 0; i < texts.length; i++) {
      const v = embCache.get(texts[i]!);
      if (v) out[i] = v;
      else {
        missIdx.push(i);
        missTxt.push(texts[i]!);
      }
    }
    if (missTxt.length > 0) {
      const vecs = await embedder.embed(missTxt);
      for (let j = 0; j < missIdx.length; j++) {
        embCache.set(missTxt[j]!, vecs[j]!);
        out[missIdx[j]!] = vecs[j]!;
      }
    }
    return out;
  },
};

const plannerNoThink = createBailianQueryPlanner({ apiKey, model: "qwen3.8-flash", enableThinking: false });
const plannerThink = createBailianQueryPlanner({ apiKey, model: "qwen3.8-flash", enableThinking: true });

const memNoThink = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker, planner: plannerNoThink });
const memThink = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker, planner: plannerThink });
for (const f of seedDataset.seedFacts) {
  memNoThink.addFact(f);
  memThink.addFact(f);
}
const embedded = await memNoThink.syncEmbeddings();
await memThink.syncEmbeddings();
console.log(`Loaded ${seedDataset.seedFacts.length} seed facts (${embedded} active embedded). Running 30 hard PK cases with qwen3.8-flash...\n`);

type Mode = "hybrid_rerank" | "qwen3.8-flash(2-layer-index)";
const modes: Mode[] = ["hybrid_rerank", "qwen3.8-flash(2-layer-index)"];

interface Outcome {
  id: string;
  category: string;
  query: string;
  expected: string[];
  actual: string[];
  pass: boolean;
  recall: number;
  precision: number;
  forbiddenHit: string[];
  latencyMs: number;
  plan?: QueryPlan;
}

const results: Record<Mode, Outcome[]> = {
  hybrid_rerank: [],
  "qwen3.8-flash(2-layer-index)": [],
};

async function mapPool<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      out[idx] = await fn(items[idx]!);
    }
  });
  await Promise.all(workers);
  return out;
}

for (const mode of modes) {
  results[mode] = await mapPool(hardDataset.cases, 6, async (tc) => {
    const t0 = performance.now();
    let plan: QueryPlan | undefined;
    let hits;
    if (mode === "qwen3.8-flash(2-layer-index)") {
      const r = await memNoThink.recallWithPlan(tc.query, { limit: 6 });
      plan = r.plan;
      hits = r.hits;
    } else {
      hits = await memNoThink.recall(tc.query, { mode: "hybrid_rerank", limit: 6 });
    }
    const latencyMs = Math.round(performance.now() - t0);
    const actual = hits.map((h) => h.fact.id);
    const expected = tc.expectedFactIds;
    const forbidden = tc.mustNotRecall ?? [];
    const forbiddenHit = actual.filter((id) => forbidden.includes(id));

    const isNeg = tc.category === "tech_overlap_negative" || tc.category === "adversarial_overreach";
    let pass = false;
    let recall = 1;
    let precision = 1;
    if (isNeg) {
      pass = actual.length <= (tc.maxAllowedRecalls ?? 0);
      recall = pass ? 1 : 0;
      precision = pass ? 1 : 0;
    } else {
      const matched = expected.filter((id) => actual.includes(id));
      recall = expected.length > 0 ? matched.length / expected.length : 1;
      precision = actual.length > 0 ? matched.length / actual.length : 0;
      pass = matched.length === expected.length && forbiddenHit.length === 0;
    }

    return {
      id: tc.id,
      category: tc.category,
      query: tc.query,
      expected,
      actual,
      pass,
      recall,
      precision,
      forbiddenHit,
      latencyMs,
      plan,
    };
  });
}

console.log("=== HARD 30-CASE SHOWDOWN SUMMARY ===");
for (const mode of modes) {
  const rows = results[mode];
  const passOf = (cat?: string) => {
    const sub = cat ? rows.filter((r) => r.category === cat) : rows;
    return `${sub.filter((x) => x.pass).length}/${sub.length}`;
  };
  const pos = rows.filter((r) => r.category === "multi_intent_cross_domain" || r.category === "deep_implicit");
  const avgRecall = (pos.reduce((s, r) => s + r.recall, 0) / pos.length) * 100;
  const avgPrec = (pos.reduce((s, r) => s + r.precision, 0) / pos.length) * 100;
  const avgLat = Math.round(rows.reduce((s, r) => s + r.latencyMs, 0) / rows.length);
  console.log(
    `[${mode.padEnd(21)}] Total=${passOf().padEnd(5)} | MultiIntent=${passOf("multi_intent_cross_domain").padEnd(5)} | DeepImplicit=${passOf("deep_implicit")} | TechNeg=${passOf("tech_overlap_negative")} | AdvNeg=${passOf("adversarial_overreach")} | Recall=${avgRecall.toFixed(1)}% Prec=${avgPrec.toFixed(1)}% | AvgLat=${avgLat}ms`,
  );
}

console.log("\n=== REMAINING FAILURES IN qwen3.8-flash(2-layer-index) ===");
for (let i = 0; i < hardDataset.cases.length; i++) {
  const tc = hardDataset.cases[i]!;
  const p = results["qwen3.8-flash(2-layer-index)"][i]!;
  if (!p.pass) {
    console.log(
      `${tc.id} [${tc.category}] "${tc.query}"\n  exp=[${tc.expectedFactIds.join(",")}]\n  2-layer-index (FAIL, ${p.latencyMs}ms): dirs=${JSON.stringify(p.plan?.directions ?? [])} got=[${p.actual.join(",")}]`,
    );
  }
}

writeFileSync(
  resolve("reports/inproc/last-hard-pk-report.json"),
  JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2),
);
memNoThink.close();
memThink.close();

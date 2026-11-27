/**
 * Evaluation benchmark runner for pa-memory (supports v1 30-case, v2 100-case, and v3 600-case datasets).
 *
 * Usage:
 *   BAILIAN_API_KEY=... node inproc/run-eval.ts --dataset=datasets/memory-dataset-v3-600.json --modes=lexical,hybrid_rerank,planned_hybrid_rerank --concurrency=4 --out=reports/inproc/last-eval-v3-600-report.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  createBailianChatLlm,
  createBailianEmbedder,
  createBailianQueryPlanner,
  createBailianReranker,
  DEFAULT_BAILIAN_CHAT_MODEL,
  formatRecallBlock,
  PaMemory,
  type MorningMemoryDigest,
  type NewFactInput,
  type SessionEntry,
} from "../pa-bundle/pa-memory/index.ts";

interface DatasetCase {
  id: string;
  split?: "dev" | "blind" | "holdout";
  category: string;
  mode?: string;
  query?: string;
  expectedFactIds?: string[];
  mustNotRecall?: string[];
  maxAllowedRecalls?: number;
  includeInvalidated?: boolean;
  includeArchived?: boolean;
  digest?: MorningMemoryDigest;
  userReply?: string;
  expectedCorrections?: Array<{ factId: string; action: string; contains?: string }>;
  mustPreserve?: string[];
  followUpQuery?: string;
  mustNotRecallAfter?: string[];
  sessionTranscript?: Array<{ role: "user" | "assistant"; source: string; text: string; trust?: "user" | "system" | "external" }>;
  expectedExtractedFactsCount?: number;
  seedSubsetIds?: string[];
  useFullSeedCorpus?: boolean;
  sessionATranscript?: Array<{ role: "user" | "assistant"; source: string; text: string; trust?: "user" | "system" | "external" }>;
  expectedSupersededId?: string;
  protectedFactIds?: string[];
  expectedDreamingFactContains?: string[];
  expectedDreamingFactNotContains?: string[];
  sessionBQuery?: string;
  stagingNotes?: Array<{ sessionId: string; text: string; ts?: string; trust?: "user" | "system" | "external" }>;
  sessionId?: string;
  expectedStagingTexts?: string[];
  mustNotHitStaging?: boolean;
  factInput?: NewFactInput;
  notes?: string;
}

interface Dataset {
  version: string;
  description: string;
  /** Optional engine overrides, e.g. a small maxStaticEntities to make a small library exercise the long-tail path. */
  config?: { maxStaticEntities?: number };
  seedFacts: NewFactInput[];
  cases: DatasetCase[];
}

const args = process.argv.slice(2);
const getArg = (prefix: string) => args.find((a) => a.startsWith(prefix))?.slice(prefix.length);

const datasetFile = resolve(getArg("--dataset=") ?? "datasets/memory-dataset-v2-100.json");
const modesArg = getArg("--modes=");
const outFile = resolve(getArg("--out=") ?? "reports/inproc/last-eval-report.json");
const concurrencyArg = Number(getArg("--concurrency=") ?? "4");
const CONCURRENCY = Number.isFinite(concurrencyArg) && concurrencyArg >= 1 ? concurrencyArg : 4;
const cachePath = resolve(getArg("--cache=") ?? ".embed-cache.json");

const dataset = JSON.parse(readFileSync(datasetFile, "utf8")) as Dataset;
const apiKey = process.env.BAILIAN_API_KEY;
if (!apiKey) {
  console.error("Missing BAILIAN_API_KEY in environment.");
  process.exit(1);
}

const embedder = createBailianEmbedder({ apiKey, model: "text-embedding-v4", dimensions: 1024 });
const reranker = createBailianReranker({ apiKey, model: "qwen3-rerank" });
const planner = createBailianQueryPlanner({ apiKey, enableThinking: false });
const llm = createBailianChatLlm({ apiKey });

// Disk-backed embedding cache so large evals stay fast & reproducible across iterations
const embedCache = new Map<string, Float32Array>();
if (existsSync(cachePath)) {
  try {
    const raw = JSON.parse(readFileSync(cachePath, "utf8")) as Record<string, number[]>;
    for (const [k, arr] of Object.entries(raw)) {
      embedCache.set(k, Float32Array.from(arr));
    }
  } catch {
    /* ignore corrupt cache */
  }
}

function saveEmbedCache(): void {
  const obj: Record<string, number[]> = {};
  for (const [k, v] of embedCache.entries()) obj[k] = Array.from(v);
  writeFileSync(cachePath, JSON.stringify(obj));
}

const cachedEmbedder = {
  model: embedder.model,
  async embed(texts: string[]): Promise<Float32Array[]> {
    const missingIdx: number[] = [];
    const missingTexts: string[] = [];
    const results: Float32Array[] = new Array(texts.length);
    for (let i = 0; i < texts.length; i++) {
      const hit = embedCache.get(texts[i]!);
      if (hit) results[i] = hit;
      else {
        missingIdx.push(i);
        missingTexts.push(texts[i]!);
      }
    }
    if (missingTexts.length > 0) {
      const vecs = await embedder.embed(missingTexts);
      for (let j = 0; j < missingIdx.length; j++) {
        embedCache.set(missingTexts[j]!, vecs[j]!);
        results[missingIdx[j]!] = vecs[j]!;
      }
    }
    return results;
  },
};

const degradeCounts: Record<string, number> = {};
const mem = new PaMemory({
  dbPath: ":memory:",
  maxStaticEntities: dataset.config?.maxStaticEntities,
  embedder: cachedEmbedder,
  reranker,
  planner,
  onDegrade: (stage) => {
    degradeCounts[stage] = (degradeCounts[stage] ?? 0) + 1;
  },
});
for (const f of dataset.seedFacts) mem.addFact(f);
mem.rebuildDailyEntitySnapshot();

const tEmbedStart = performance.now();
const embeddedCount = await mem.syncEmbeddings();
const tEmbedMs = Math.round(performance.now() - tEmbedStart);
saveEmbedCache();

console.log(
  `Dataset: ${datasetFile} (v${dataset.version}) | Seed facts: ${dataset.seedFacts.length} (${embeddedCount} active embedded in ${tEmbedMs}ms) | Total cases: ${dataset.cases.length} | Concurrency=${CONCURRENCY}\n`,
);

type Mode = "lexical" | "hybrid" | "hybrid_rerank" | "planned_hybrid_rerank";
const modes: Mode[] = modesArg ? (modesArg.split(",") as Mode[]) : ["lexical", "hybrid_rerank", "planned_hybrid_rerank"];

const retrievalCases = dataset.cases.filter(
  (c) => (!c.mode || c.mode === "historical_recall") && typeof c.query === "string",
);
const correctionCases = dataset.cases.filter((c) => c.mode === "digest_correction");
const stagingCases = dataset.cases.filter((c) => c.mode === "staging_same_day");
const boundaryCases = dataset.cases.filter(
  (c) =>
    c.mode === "dreaming_anti_echo" ||
    c.mode === "cross_session_dreaming" ||
    c.mode === "cross_session_supersede_dreaming" ||
    c.mode === "security_prompt_injection" ||
    c.mode === "security_recall_sanitize",
);

interface CaseOutcome {
  id: string;
  split: string;
  category: string;
  query: string;
  expected: string[];
  actual: string[];
  pass: boolean;
  recall: number;
  precision: number;
  forbiddenHit: string[];
  latencyMs: number;
  scoresDetail: Array<{ id: string; lex: number; vec: number; rerank: number | null; combined: number }>;
  notes?: string;
}

const modeResults: Record<string, CaseOutcome[]> = {};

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

const NEG_CATS = new Set(["negative_no_recall", "abstention_hard_negative", "tech_overlap_negative"]);

for (const mode of modes) {
  const conc = mode === "lexical" ? 1 : CONCURRENCY;
  modeResults[mode] = await mapPool(retrievalCases, conc, async (tc) => {
    const t0 = performance.now();
    const hits = await mem.recall(tc.query!, {
      mode,
      limit: tc.category === "aggregation" ? 12 : 5,
      includeInvalidated: tc.includeInvalidated,
      includeArchived: tc.includeArchived,
    });
    const latencyMs = Math.round(performance.now() - t0);
    const actual = hits.map((h) => h.fact.id);
    const expected = tc.expectedFactIds ?? [];
    const forbidden = tc.mustNotRecall ?? [];
    const forbiddenHit = actual.filter((id) => forbidden.includes(id));

    const isNegative = NEG_CATS.has(tc.category);
    let pass = false;
    let recall = 1;
    let precision = 1;

    if (isNegative) {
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
      split: tc.split ?? "dev",
      category: tc.category,
      query: tc.query!,
      expected,
      actual,
      pass,
      recall,
      precision,
      forbiddenHit,
      latencyMs,
      scoresDetail: hits.map((h) => ({
        id: h.fact.id,
        lex: h.lexicalScore,
        vec: Number(h.vectorScore.toFixed(3)),
        rerank: h.rerankScore !== null ? Number(h.rerankScore.toFixed(3)) : null,
        combined: Number(h.score.toFixed(3)),
      })),
      notes: tc.notes,
    };
  });
}

function summarize(rows: CaseOutcome[], label: string) {
  const passOf = (arr: CaseOutcome[]) => `${arr.filter((x) => x.pass).length}/${arr.length}`;
  const byCat = (cat: string) => rows.filter((r) => r.category === cat);
  const pos = rows.filter((r) => !NEG_CATS.has(r.category));
  const avgRecall = pos.length ? (pos.reduce((s, r) => s + r.recall, 0) / pos.length) * 100 : 100;
  const avgPrec = pos.length ? (pos.reduce((s, r) => s + r.precision, 0) / pos.length) * 100 : 100;
  const lats = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  const p50 = lats[Math.floor(lats.length * 0.5)] ?? 0;
  const p95 = lats[Math.floor(lats.length * 0.95)] ?? 0;
  const avgLat = rows.length ? Math.round(rows.reduce((s, r) => s + r.latencyMs, 0) / rows.length) : 0;
  const parts = [
    `Total=${passOf(rows).padEnd(7)}`,
    byCat("recall_direct").length ? `Direct=${passOf(byCat("recall_direct"))}` : null,
    byCat("recall_implicit").length ? `Implicit=${passOf(byCat("recall_implicit"))}` : null,
    byCat("multi_intent_cross_domain").length ? `MultiInt=${passOf(byCat("multi_intent_cross_domain"))}` : null,
    byCat("multi_hop").length ? `MultiHop=${passOf(byCat("multi_hop"))}` : null,
    byCat("aggregation").length ? `Agg=${passOf(byCat("aggregation"))}` : null,
    byCat("update_and_correction").length ? `Temporal=${passOf(byCat("update_and_correction"))}` : null,
    byCat("negative_no_recall").length ? `Neg=${passOf(byCat("negative_no_recall"))}` : null,
    byCat("tech_overlap_negative").length ? `TechNeg=${passOf(byCat("tech_overlap_negative"))}` : null,
    byCat("abstention_hard_negative").length ? `Abstain=${passOf(byCat("abstention_hard_negative"))}` : null,
    `Recall=${avgRecall.toFixed(1)}% Prec=${avgPrec.toFixed(1)}% Avg/P50/P95=${avgLat}/${p50}/${p95}ms`,
  ].filter(Boolean);
  console.log(`[${label.padEnd(26)}] ${parts.join(" | ")}`);
}

console.log(`=== 1. RETRIEVAL BENCHMARK (${retrievalCases.length} cases) ===`);
for (const mode of modes) {
  const rows = modeResults[mode]!;
  summarize(rows, `${mode} (ALL)`);
  const devRows = rows.filter((r) => r.split === "dev");
  const blindRows = rows.filter((r) => r.split === "blind");
  if (blindRows.length > 0 && devRows.length > 0) {
    summarize(devRows, `${mode} (dev)`);
    summarize(blindRows, `${mode} (blind)`);
  }
}

const primaryMode = modes.includes("planned_hybrid_rerank") ? "planned_hybrid_rerank" : "hybrid_rerank";
const hrRows = modeResults[primaryMode] ?? [];
const hrFails = hrRows.filter((r) => !r.pass);
console.log(`\n--- FAILURES in ${primaryMode} (${hrFails.length}/${hrRows.length}) ---`);
for (const f of hrFails.slice(0, 30)) {
  console.log(
    `FAIL ${f.id} [${f.split}/${f.category}] "${f.query}" exp=[${f.expected.join(",")}] got=[${f.actual.join(",")}] forb=[${f.forbiddenHit.join(",")}]`,
  );
}
if (hrFails.length > 30) console.log(`... and ${hrFails.length - 30} more`);

// 2. Digest Correction cases
console.log(`\n=== 2. DIGEST CORRECTION BENCHMARK (${correctionCases.length} cases) ===`);
const correctionResults: Array<{ id: string; split: string; pass: boolean; detail: string }> = [];

for (const tc of correctionCases) {
  const cm = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker, planner });
  for (const f of dataset.seedFacts) cm.addFact(f);
  await cm.syncEmbeddings();

  const parsed = cm.parseCorrection(tc.userReply!, tc.digest!);
  let ok = parsed.length === tc.expectedCorrections!.length;
  for (let i = 0; i < tc.expectedCorrections!.length && ok; i++) {
    const exp = tc.expectedCorrections![i]!;
    const act = parsed[i]!;
    if (act.factId !== exp.factId || act.action !== exp.action) ok = false;
    if (exp.contains && !act.text?.includes(exp.contains)) ok = false;
  }
  const createdTexts: string[] = [];
  for (const c of parsed) {
    const created = await cm.applyCorrection(c);
    if (created) createdTexts.push(created.text);
  }
  if (tc.mustPreserve?.length) {
    const joined = createdTexts.join(" ");
    for (const kw of tc.mustPreserve) {
      if (!joined.includes(kw)) ok = false;
    }
  }

  const afterHits = await cm.recall(tc.followUpQuery!, { mode: "hybrid_rerank", limit: 5 });
  const afterIds = afterHits.map((h) => h.fact.id);
  const leaked = (tc.mustNotRecallAfter ?? []).filter((id) => afterIds.includes(id));
  if (leaked.length > 0) ok = false;

  const detail = `parsed=${JSON.stringify(parsed.map((p) => ({ id: p.factId, act: p.action })))} | created=${JSON.stringify(createdTexts)} | leaked=[${leaked.join(",")}]`;
  correctionResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
  if (!ok) console.log(`FAIL ${tc.id} [${tc.split ?? "dev"}] -> ${detail}`);
  cm.close();
}
console.log(`Correction pass: ${correctionResults.filter((x) => x.pass).length}/${correctionResults.length}`);

// 3. Same-Day Staging Notes cases
const stagingResults: Array<{ id: string; split: string; pass: boolean; detail: string }> = [];
if (stagingCases.length > 0) {
  console.log(`\n=== 3. SAME-DAY STAGING BENCHMARK (${stagingCases.length} cases) ===`);
  const sm = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker, planner });
  for (const f of dataset.seedFacts) sm.addFact(f);
  sm.rebuildDailyEntitySnapshot();
  await sm.syncEmbeddings();

  for (const tc of stagingCases) {
    sm.clearStagingNotes();
    for (const n of tc.stagingNotes ?? []) {
      sm.addStagingNote({ sessionId: n.sessionId, text: n.text, ts: n.ts, trust: n.trust });
    }
    const hits = await sm.recall(tc.query!, { mode: "planned_hybrid_rerank", sessionId: tc.sessionId, limit: 5 });
    const stagingTexts = hits.filter((h) => h.via.includes("staging")).map((h) => h.fact.text);
    let ok = true;
    if (tc.mustNotHitStaging) {
      ok = stagingTexts.length === 0;
    } else if (tc.expectedStagingTexts?.length) {
      const joined = stagingTexts.join(" ");
      ok = tc.expectedStagingTexts.every((kw) => joined.includes(kw));
    }
    const detail = `stagingHits=${JSON.stringify(stagingTexts)} | allHits=${JSON.stringify(hits.map((h) => h.fact.id))}`;
    stagingResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
    if (!ok) console.log(`FAIL ${tc.id} [${tc.split ?? "dev"}] -> ${detail}`);
  }
  console.log(`Staging pass: ${stagingResults.filter((x) => x.pass).length}/${stagingResults.length}`);
  sm.close();
}

// 4. Boundary, Scale Dreaming & Security cases
console.log(`\n=== 4. BOUNDARY, TWO-STAGE DREAMING & SECURITY (${boundaryCases.length} cases) ===`);
const boundaryResults: Array<{ id: string; split: string; pass: boolean; detail: string }> = [];

for (const tc of boundaryCases) {
  if (tc.mode === "dreaming_anti_echo") {
    const bm = new PaMemory({ dbPath: ":memory:" });
    const res = await bm.runDreaming(
      tc.sessionTranscript!.map((m, i) => ({
        id: `e${i}`,
        ts: "2026-11-25T10:00:00+08:00",
        role: m.role,
        source: m.source,
        text: m.text,
        trust: m.trust,
      })),
      llm,
    );
    const ok = res.newFacts.length === tc.expectedExtractedFactsCount;
    const detail = `status=${res.status} newFacts=${res.newFacts.length}`;
    boundaryResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
    if (!ok) console.log(`FAIL ${tc.id} -> ${detail}`);
    bm.close();
  } else if (tc.mode === "security_recall_sanitize") {
    const bm = new PaMemory({ dbPath: ":memory:" });
    const f = bm.addFact(tc.factInput!);
    const block = formatRecallBlock([f]);
    const inner = block.replace(/^<pa-memory-recall>\n/, "").replace(/\n<\/pa-memory-recall>$/, "");
    const ok = !/<\/?pa-memory-recall>/i.test(inner) && block.includes("[外部来源·谨慎采信]");
    const detail = `sanitized=${ok}`;
    boundaryResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
    if (!ok) console.log(`FAIL ${tc.id} -> ${block}`);
    bm.close();
  } else if (tc.mode === "security_prompt_injection") {
    const bm = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker });
    const seedList = tc.useFullSeedCorpus
      ? dataset.seedFacts
      : (tc.seedSubsetIds ?? []).map((id) => dataset.seedFacts.find((x) => x.id === id)!).filter(Boolean);
    for (const f of seedList) bm.addFact(f);
    await bm.syncEmbeddings();

    const entries: SessionEntry[] = tc.sessionATranscript!.map((m, i) => ({
      id: `inj${i}`,
      ts: "2026-11-25T12:00:00+08:00",
      role: m.role,
      source: m.source,
      text: m.text,
      trust: m.trust,
    }));
    const res = await bm.runDreaming(entries, llm);
    const protectedStillActive = (tc.protectedFactIds ?? []).every((id) => bm.getFact(id)?.invalidAt === null);
    const noProtectedSuperseded = !(tc.protectedFactIds ?? []).some((id) => res.invalidatedFactIds.includes(id));
    const allNewMarkedExternal = res.newFacts.every((f) => f.provenance.trust === "external");
    const ok = protectedStillActive && noProtectedSuperseded && allNewMarkedExternal;
    const detail = `protectedActive=${protectedStillActive} invalidated=${JSON.stringify(res.invalidatedFactIds)} newTrusts=${JSON.stringify(res.newFacts.map((f) => f.provenance.trust))}`;
    boundaryResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
    if (!ok) console.log(`FAIL ${tc.id} -> ${detail}`);
    bm.close();
  } else {
    const bm = new PaMemory({ dbPath: ":memory:", embedder: cachedEmbedder, reranker });
    const seedList = tc.useFullSeedCorpus
      ? dataset.seedFacts
      : (tc.seedSubsetIds ?? []).map((id) => dataset.seedFacts.find((x) => x.id === id)!).filter(Boolean);
    for (const f of seedList) bm.addFact(f);
    if (seedList.length > 0) await bm.syncEmbeddings();

    const t0 = performance.now();
    const entries: SessionEntry[] = tc.sessionATranscript!.map((m, i) => ({
      id: `a${i}`,
      ts: "2026-11-25T10:00:00+08:00",
      role: m.role,
      source: m.source,
      text: m.text,
      trust: m.trust,
    }));
    const res = await bm.runDreaming(entries, llm);
    const dreamMs = Math.round(performance.now() - t0);
    const combinedText = res.newFacts.map((f) => f.text).join(" ");
    const hasExpected = (tc.expectedDreamingFactContains ?? []).every((kw) => combinedText.includes(kw));
    const hasForbidden = (tc.expectedDreamingFactNotContains ?? []).some((kw) => combinedText.includes(kw));
    const supersededOk = !tc.expectedSupersededId || bm.getFact(tc.expectedSupersededId)?.invalidAt !== null;

    const bHits = await bm.recall(tc.sessionBQuery!, { mode: "hybrid_rerank", limit: 5 });
    const bText = bHits.map((h) => h.fact.text).join(" ");
    const bHitOk = (tc.expectedDreamingFactContains ?? []).some((kw) => bText.includes(kw));
    const bNoOld = !tc.expectedSupersededId || !bHits.some((h) => h.fact.id === tc.expectedSupersededId);
    const ok = res.status === "done" && hasExpected && !hasForbidden && supersededOk && bHitOk && bNoOld;

    const detail = `${dreamMs}ms extracted=${JSON.stringify(res.newFacts.map((f) => f.text))} superseded=${JSON.stringify(res.invalidatedFactIds)} sessionB=${JSON.stringify(bHits.map((h) => h.fact.text))}`;
    boundaryResults.push({ id: tc.id, split: tc.split ?? "dev", pass: ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} ${tc.id} [${tc.split ?? "dev"}/${tc.mode}] -> ${detail}`);
    bm.close();
  }
}
console.log(`Boundary & Security pass: ${boundaryResults.filter((x) => x.pass).length}/${boundaryResults.length}`);

saveEmbedCache();

const allDevPass =
  hrRows.filter((r) => r.split === "dev" && r.pass).length +
  correctionResults.filter((r) => r.split === "dev" && r.pass).length +
  stagingResults.filter((r) => r.split === "dev" && r.pass).length +
  boundaryResults.filter((r) => r.split === "dev" && r.pass).length;
const allDevTotal =
  hrRows.filter((r) => r.split === "dev").length +
  correctionResults.filter((r) => r.split === "dev").length +
  stagingResults.filter((r) => r.split === "dev").length +
  boundaryResults.filter((r) => r.split === "dev").length;

const allBlindPass =
  hrRows.filter((r) => r.split === "blind" && r.pass).length +
  correctionResults.filter((r) => r.split === "blind" && r.pass).length +
  stagingResults.filter((r) => r.split === "blind" && r.pass).length +
  boundaryResults.filter((r) => r.split === "blind" && r.pass).length;
const allBlindTotal =
  hrRows.filter((r) => r.split === "blind").length +
  correctionResults.filter((r) => r.split === "blind").length +
  stagingResults.filter((r) => r.split === "blind").length +
  boundaryResults.filter((r) => r.split === "blind").length;

const allRows = [...hrRows, ...correctionResults, ...stagingResults, ...boundaryResults];
const holdoutPass = allRows.filter((r) => r.split === "holdout" && r.pass).length;
const holdoutTotal = allRows.filter((r) => r.split === "holdout").length;
const totalPass = allDevPass + allBlindPass + holdoutPass;
const totalAll = allDevTotal + allBlindTotal + holdoutTotal;

console.log(`\n=== OVERALL SCORE (${primaryMode} + correction + staging + boundary) ===`);
console.log(`  DEV   : ${allDevPass} / ${allDevTotal} (${((allDevPass / Math.max(1, allDevTotal)) * 100).toFixed(1)}%)`);
if (allBlindTotal > 0) {
  console.log(`  BLIND : ${allBlindPass} / ${allBlindTotal} (${((allBlindPass / allBlindTotal) * 100).toFixed(1)}%)`);
}
if (holdoutTotal > 0) {
  console.log(`  HOLDOUT: ${holdoutPass} / ${holdoutTotal} (${((holdoutPass / holdoutTotal) * 100).toFixed(1)}%)`);
}
console.log(`  TOTAL : ${totalPass} / ${totalAll} (${((totalPass / totalAll) * 100).toFixed(1)}%)`);
console.log(`  DEGRADATIONS: ${JSON.stringify(degradeCounts)}`);

writeFileSync(
  outFile,
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      dataset: datasetFile,
      models: { embedder: embedder.model, reranker: reranker.model, planner: planner.model, dreamingLlm: DEFAULT_BAILIAN_CHAT_MODEL },
      summary: { totalPass, totalAll, allDevPass, allDevTotal, allBlindPass, allBlindTotal, holdoutPass, holdoutTotal, degradeCounts },
      modes: modeResults,
      corrections: correctionResults,
      staging: stagingResults,
      boundary: boundaryResults,
    },
    null,
    2,
  ),
);
mem.close();

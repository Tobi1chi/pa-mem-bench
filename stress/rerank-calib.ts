// Calibrate a new reranker onto pa's reference rerank scale (qwen3-rerank) so recall thresholds keep their meaning.
// Tuning data only: the synthetic stress store + 57 probes (stress-data.json). Never point it at a hold-out.
//
//   record <stress-data.json> <dir> [scales=500,5000]
//       Builds base-<n>.db once per scale, then runs the real pre-step recall (limit 5) and deep search (limit 12) for every
//       probe with caching ports: planner plans (keyed by scale + query, shared by all rerankers so both see the same plans),
//       query embeddings, and this reranker's raw scores (rr-<slug>.json). Reranker: RERANK_URL / RERANK_MODEL (self-hosted)
//       or Bailian qwen3-rerank.
//   fit <stress-data.json> <dir> <refSlug> <candSlug>
//       Labels every (query, candidate) pair both rerankers scored (gold fact = 1), Platt-fits P(gold | logit s) for each and
//       composes cand∘ref⁻¹ into a profile s' = sigmoid(a·logit(s) + b). Writes fit-<candSlug>.json. No network.
//   sweep <stress-data.json> <dir> <candSlug> [refSlug]      (SHARD=k/N to run N processes in parallel)
//       Replays recall end to end from the caches for a grid around the fit (spread a × 0.5…2, the raw score that maps to
//       0.54 moved ±3 logits), plus raw scores and the reference. Cache misses (paths that only appear under some
//       thresholds) call the live reranker.
//   pick <stress-data.json> <dir> <candSlug>
//       Merges sweep shards and writes profile-<candSlug>.json. Probes are split by index parity: "tune" (even) picks the
//       profile, "check" (odd) reports it.
//
// env: BAILIAN_API_KEY (planner + cloud rerank), LOCAL_EMBED_URL / LOCAL_EMBED_MODEL, PLANNER_MODEL (default qwen3.7-flash),
//      RERANK_URL / RERANK_MODEL, PA_MEM_DIR (pa-memory copy, default ../pa-bundle/pa-memory)
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const memDir = resolve(import.meta.dirname, process.env.PA_MEM_DIR ?? "../pa-bundle/pa-memory");
const pa = await import(pathToFileURL(join(memDir, "index.ts")).href);
const { PaMemory, createBailianEmbedder, createBailianQueryPlanner, createBailianReranker, logit, sigmoid } = pa;

const QUERY_INSTRUCT = "Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: ";
const SEP = "\u0001";
type Probe = { id: string; subtype: string; query: string; gold: string[]; stale: string[] };
const loadJson = (f: string, d: any) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const slugOf = (m: string) => m.replace(/[^\w.-]+/g, "_");

const REF_SLUG = "qwen3-rerank";
/** The reranker behind a cache: the reference slug is always Bailian, anything else is the self-hosted RERANK_URL. */
function liveReranker(slug?: string) {
  return process.env.RERANK_URL && slug !== REF_SLUG
    ? createBailianReranker({ apiKey: "local", model: process.env.RERANK_MODEL ?? "qwen3-reranker:4b-q8_0", endpoint: process.env.RERANK_URL, timeoutMs: 30000 })
    : createBailianReranker({ apiKey: process.env.BAILIAN_API_KEY!, model: "qwen3-rerank" });
}

class Caches {
  planner: Record<string, any>;
  qemb: Record<string, number[]>;
  rr: Record<string, number>;
  misses = { planner: 0, qemb: 0, rr: 0 };
  dir: string;
  slug: string;
  constructor(dir: string, slug: string) {
    this.dir = dir;
    this.slug = slug;
    this.planner = loadJson(join(dir, "planner.json"), {});
    this.qemb = loadJson(join(dir, "qemb.json"), {});
    this.rr = loadJson(join(dir, `rr-${slug}.json`), {});
  }
  save() {
    writeFileSync(join(this.dir, "planner.json"), JSON.stringify(this.planner));
    writeFileSync(join(this.dir, "qemb.json"), JSON.stringify(this.qemb));
    writeFileSync(join(this.dir, `rr-${this.slug}.json`), JSON.stringify(this.rr));
  }
}

function makeDeps(c: Caches, scale: number) {
  const emb = createBailianEmbedder({ apiKey: "local", model: process.env.LOCAL_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.LOCAL_EMBED_URL, queryInstruct: QUERY_INSTRUCT });
  const plannerLive = createBailianQueryPlanner({ apiKey: process.env.BAILIAN_API_KEY!, enableThinking: false, model: process.env.PLANNER_MODEL ?? "qwen3.7-flash" });
  const rrLive = liveReranker(c.slug);
  const embedder = {
    model: emb.model,
    embed: (t: string[]) => emb.embed(t),
    async embedQuery(texts: string[]) {
      const miss = texts.filter((t) => !c.qemb[t]);
      if (miss.length) {
        c.misses.qemb += miss.length;
        const v = await emb.embedQuery!(miss);
        miss.forEach((t, i) => (c.qemb[t] = Array.from(v[i]!)));
      }
      return texts.map((t) => Float32Array.from(c.qemb[t]!));
    },
  };
  // Plans are keyed by scale + query only: the entity directory drifts with rescued_count during a run, and a fixed plan
  // per probe keeps every reranker / profile on identical candidate sets.
  const planner = {
    model: plannerLive.model,
    async plan(query: string, ctx?: unknown) {
      const k = `${scale}${SEP}${query}`;
      if (!c.planner[k]) {
        c.misses.planner++;
        c.planner[k] = await plannerLive.plan(query, ctx as any);
      }
      return c.planner[k];
    },
  };
  const reranker = {
    model: rrLive.model,
    async rerank(query: string, docs: string[], topN?: number) {
      const miss = [...new Set(docs.filter((d) => c.rr[query + SEP + d] === undefined))];
      if (miss.length) {
        c.misses.rr += miss.length;
        const res = await rrLive.rerank(query, miss);
        for (const r of res) c.rr[query + SEP + miss[r.index]!] = r.score;
      }
      const items = docs.map((d, index) => ({ index, score: c.rr[query + SEP + d] ?? 0 }));
      items.sort((a, b) => b.score - a.score);
      return topN ? items.slice(0, topN) : items;
    },
  };
  return { embedder, planner, reranker };
}

async function ensureBase(data: any, dir: string, n: number) {
  const base = join(dir, `base-${n}.db`);
  if (existsSync(base)) return base;
  const c = new Caches(dir, "_base");
  const mem = new PaMemory({ dbPath: base, ...makeDeps(c, n), rerankProfile: null });
  for (const f of [...data.core, ...data.stream.slice(0, n)]) mem.addFact(f);
  await mem.syncEmbeddings();
  mem.close();
  return base;
}

/** Runs every probe through recall + deep search on a fresh copy of the base store. */
async function runProbes(data: any, dir: string, n: number, c: Caches, profile: { a: number; b: number } | null, tag = "") {
  const work = join(dir, `work-${n}${tag ? `-${tag}` : ""}.db`);
  rmSync(work, { force: true });
  copyFileSync(join(dir, `base-${n}.db`), work);
  const mem = new PaMemory({ dbPath: work, ...makeDeps(c, n), maxStaticEntities: 400, rerankProfile: profile ? { model: "calib", ...profile } : null });
  const rows = [];
  for (const [i, p] of (data.probes as Probe[]).entries()) {
    const rec = await mem.recall(p.query, { limit: 5 }).catch((e: unknown) => (console.error("recall", p.id, String(e)), []));
    const deep = await mem.deepSearch({ query: p.query, limit: 12 }).catch((e: unknown) => (console.error("deep", p.id, String(e)), []));
    const ri = rec.map((h: any) => h.fact.id), di = deep.map((h: any) => h.fact.id);
    rows.push({
      i, id: p.id, pos: p.gold.length > 0,
      recAll: p.gold.length > 0 && p.gold.every((g) => ri.includes(g)),
      deepAll: p.gold.length > 0 && p.gold.every((g) => di.includes(g)),
      recN: ri.length,
      distract: ri.filter((x: string) => x.startsWith("S")).length,
    });
  }
  mem.close();
  rmSync(work, { force: true });
  return rows;
}

type Row = Awaited<ReturnType<typeof runProbes>>[number];
function summarize(rows: Row[]) {
  const pos = rows.filter((r) => r.pos), neg = rows.filter((r) => !r.pos);
  const rec = pos.filter((r) => r.recAll).length, deep = pos.filter((r) => r.deepAll).length;
  const abst = neg.filter((r) => r.recN === 0).length;
  const distract = rows.reduce((a, r) => a + r.distract, 0) / rows.length;
  // utility: gold fully injected / fully found, abstentions count double, each distractor per probe costs 10 points
  return { rec, deep, pos: pos.length, abst, neg: neg.length, distract: +distract.toFixed(2), J: +(rec + deep + 2 * abst - 10 * distract).toFixed(1) };
}

function plattFit(xs: number[], ys: number[]) {
  // Platt scaling: logistic regression on smoothed targets (avoids divergence on near-separable data), damped Newton
  const np = ys.filter(Boolean).length, nn = ys.length - np;
  const t = ys.map((y) => (y ? (np + 1) / (np + 2) : 1 / (nn + 2)));
  const loss = (al: number, be: number) =>
    xs.reduce((acc, x, i) => { const z = al * x + be; return acc + Math.log1p(Math.exp(-Math.abs(z))) + Math.max(z, 0) - t[i]! * z; }, 0);
  let al = 1, be = 0, L = loss(al, be);
  for (let it = 0; it < 200; it++) {
    let g0 = 0, g1 = 0, h00 = 1e-9, h01 = 0, h11 = 1e-9;
    for (let i = 0; i < xs.length; i++) {
      const p = sigmoid(al * xs[i]! + be), w = p * (1 - p), e = p - t[i]!;
      g0 += e * xs[i]!; g1 += e; h00 += w * xs[i]! * xs[i]!; h01 += w * xs[i]!; h11 += w;
    }
    const det = h00 * h11 - h01 * h01;
    const d0 = (h11 * g0 - h01 * g1) / det, d1 = (h00 * g1 - h01 * g0) / det;
    let step = 1, na = al, nb = be, NL = L;
    for (; step > 1e-6; step /= 2) {
      na = al - step * d0; nb = be - step * d1; NL = loss(na, nb);
      if (NL <= L) break;
    }
    if (step <= 1e-6 || L - NL < 1e-10) { if (NL <= L) { al = na; be = nb; } break; }
    al = na; be = nb; L = NL;
  }
  return { alpha: al, beta: be };
}
const auc = (pos: number[], neg: number[]) => {
  let s = 0;
  for (const p of pos) for (const q of neg) s += p > q ? 1 : p === q ? 0.5 : 0;
  return s / (pos.length * neg.length);
};
const qs = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return [0.1, 0.5, 0.9].map((p) => s[Math.floor(p * (s.length - 1))]!.toFixed(3)).join("/"); };

const [cmd, dataFile, dir, ...rest] = process.argv.slice(2);
if (!cmd || !dataFile || !dir) {
  console.error("usage: rerank-calib.ts record|fit|sweep <stress-data.json> <dir> …");
  process.exit(2);
}
const data = JSON.parse(readFileSync(dataFile, "utf8"));
mkdirSync(dir, { recursive: true });
const scales: number[] = loadJson(join(dir, "scales.json"), null) ?? (rest[0] ?? "500,5000").split(",").map(Number);

if (cmd === "record") {
  writeFileSync(join(dir, "scales.json"), JSON.stringify(scales));
  const model = liveReranker().model;
  const slug = slugOf(model);
  writeFileSync(join(dir, `meta-${slug}.json`), JSON.stringify({ model }));
  for (const n of scales) {
    await ensureBase(data, dir, n);
    const c = new Caches(dir, slug);
    const t0 = Date.now();
    const s = summarize(await runProbes(data, dir, n, c, null));
    c.save();
    console.log(JSON.stringify({ slug, scale: n, raw: s, misses: c.misses, ms: Date.now() - t0 }));
  }
} else if (cmd === "fit") {
  const [refSlug, candSlug] = rest;
  const ref = loadJson(join(dir, `rr-${refSlug}.json`), {}), cand = loadJson(join(dir, `rr-${candSlug}.json`), {});
  const textIds = new Map<string, string[]>();
  for (const f of [...data.core, ...data.stream]) textIds.set(f.text, [...(textIds.get(f.text) ?? []), f.id]);
  const goldOf = new Map<string, Set<string>>((data.probes as Probe[]).map((p) => [p.query, new Set(p.gold)]));
  const pairs: Array<{ r: number; c: number; y: number }> = [];
  for (const k of Object.keys(ref)) {
    if (cand[k] === undefined) continue;
    const [q, d] = k.split(SEP) as [string, string];
    const gold = goldOf.get(q);
    if (!gold) continue;
    pairs.push({ r: ref[k], c: cand[k], y: (textIds.get(d) ?? []).some((id) => gold.has(id)) ? 1 : 0 });
  }
  const ys = pairs.map((p) => p.y);
  const fr = plattFit(pairs.map((p) => logit(p.r)), ys), fc = plattFit(pairs.map((p) => logit(p.c)), ys);
  // P_ref(s_ref) = P_cand(s) ⇒ logit(s_ref) = (alpha_c·logit(s) + beta_c − beta_r) / alpha_r
  const a = fc.alpha / fr.alpha, b = (fc.beta - fr.beta) / fr.alpha;
  const mapped = pairs.map((p) => sigmoid(a * logit(p.c) + b));
  const split = (xs: number[]) => [xs.filter((_, i) => ys[i]), xs.filter((_, i) => !ys[i])] as const;
  const out = {
    candSlug, refSlug, pairs: pairs.length, gold: ys.filter(Boolean).length, ref: fr, cand: fc, a: +a.toFixed(4), b: +b.toFixed(4),
    // raw candidate score that lands on pa's main thresholds after mapping
    rawAt: Object.fromEntries([0.38, 0.54].map((t) => [t, +sigmoid((logit(t) - b) / a).toPrecision(3)])),
    auc: { ref: +auc(...split(pairs.map((p) => p.r))).toFixed(3), cand: +auc(...split(pairs.map((p) => p.c))).toFixed(3) },
    quantiles_gold_other: {
      ref: split(pairs.map((p) => p.r)).map(qs), candRaw: split(pairs.map((p) => p.c)).map(qs), candMapped: split(mapped).map(qs),
    },
  };
  writeFileSync(join(dir, `fit-${candSlug}.json`), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
} else if (cmd === "sweep") {
  // SHARD=k/N runs every N-th config (parallel processes); shards keep cache misses in memory only.
  const [candSlug, refSlug = REF_SLUG] = rest;
  const [k, N] = (process.env.SHARD ?? "0/1").split("/").map(Number) as [number, number];
  const fit = loadJson(join(dir, `fit-${candSlug}.json`), null);
  if (!fit) throw new Error(`run fit first (fit-${candSlug}.json)`);
  const configs: Array<{ name: string; slug: string; p: { a: number; b: number } | null }> = [
    { name: "reference", slug: refSlug, p: null },
    { name: "raw", slug: candSlug, p: null },
  ];
  // a scales the spread; dx moves the raw score that maps to 0.54 by dx logit units (+ = stricter)
  const x54 = (logit(0.54) - fit.b) / fit.a;
  for (const ma of [0.5, 0.75, 1, 1.5, 2]) for (const dx of [-3, -1.5, 0, 1.5, 3]) {
    const a = fit.a * ma, b = logit(0.54) - a * (x54 + dx);
    const p = { a: +a.toFixed(4), b: +b.toFixed(4) };
    configs.push({ name: `a×${ma} dx${dx >= 0 ? "+" : ""}${dx}${ma === 1 && dx === 0 ? " (fit)" : ""}`, slug: candSlug, p });
  }
  const outFile = join(dir, `sweep-${candSlug}.${k}.jsonl`);
  rmSync(outFile, { force: true });
  for (const [ci, cfg] of configs.entries()) {
    if (ci % N !== k) continue;
    const c = new Caches(dir, cfg.slug);
    const per: Record<string, any> = {};
    for (const n of scales) {
      const rows = await runProbes(data, dir, n, c, cfg.p, `${k}`);
      per[n] = { tune: summarize(rows.filter((r) => r.i % 2 === 0)), check: summarize(rows.filter((r) => r.i % 2 === 1)) };
    }
    if (N === 1) c.save();
    writeFileSync(outFile, JSON.stringify({ ci, ...cfg, per, misses: c.misses }) + "\n", { flag: "a" });
    console.log(ci, cfg.name, JSON.stringify(c.misses));
  }
} else if (cmd === "pick") {
  // merge sweep shards, print the table, write profile-<slug>.json chosen on the tune half
  const [candSlug] = rest;
  const { readdirSync } = await import("node:fs");
  const results = readdirSync(dir).filter((f) => f.startsWith(`sweep-${candSlug}.`) && f.endsWith(".jsonl"))
    .flatMap((f) => readFileSync(join(dir, f), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)))
    .sort((x, y) => x.ci - y.ci);
  const J = (r: any, h: string) => +scales.reduce((a, n) => a + r.per[n][h].J, 0).toFixed(1);
  const cell = (s: any) => `rec ${s.rec}/${s.pos} deep ${s.deep}/${s.pos} abst ${s.abst}/${s.neg} dis ${s.distract}`;
  for (const r of results) {
    const both = (n: number) => { const t = r.per[n].tune, c = r.per[n].check; return cell({ rec: t.rec + c.rec, deep: t.deep + c.deep, pos: t.pos + c.pos, abst: t.abst + c.abst, neg: t.neg + c.neg, distract: +((t.distract * 29 + c.distract * 28) / 57).toFixed(2) }); };
    console.log(`${r.name.padEnd(18)} Jtune ${String(J(r, "tune")).padStart(6)} Jcheck ${String(J(r, "check")).padStart(6)} | ${scales.map((n) => `${n}: ${both(n)}`).join(" | ")} | rr misses ${r.misses.rr}`);
  }
  const best = results.filter((r) => r.p).sort((x, y) => J(y, "tune") - J(x, "tune"))[0];
  const model = loadJson(join(dir, `meta-${candSlug}.json`), { model: candSlug }).model;
  const profile = { model, a: best.p.a, b: best.p.b, note: `rerank-calib on stress-data (tune half), ${best.name}: Jtune ${J(best, "tune")}, Jcheck ${J(best, "check")}` };
  writeFileSync(join(dir, `profile-${candSlug}.json`), JSON.stringify(profile, null, 1));
  console.log("best by tune half:", JSON.stringify(profile));
} else {
  throw new Error(`unknown command ${cmd}`);
}

// Offline write-path check for Dreaming on dense, same-day teach / reinforce / change scenarios.
// Per scenario: fresh empty store, the user's messages as one day log (teach 10:00, reinforce 14:00,
// change 19:00 local), one Dreaming run, then deepseek-flash checks per probe whether the active facts alone
// support all gold points (YES / PARTIAL / NO). Only the write path is measured: no recall, no agent.
// SPLIT=1: each session on its own day (from 2026-11-23), one Dreaming per night, so later sessions must update
// what earlier nights wrote. Facts are shown to the checker the way the agent sees them (with their date), and each probe
// is checked twice: live facts only (kept) and live + replaced versions (keptHist, what history search can reach).
// RECALL=1: after Dreaming, run pa's real auto-recall (planner + rerank, limit 5) for each probe and judge only the
// injected block, once as before (recallKept) and once with the versions each hit replaced shown under it (recallPrev).
//   planner: PLANNER_MODEL (default qwen3.7-flash; gpt-* goes to OpenAI); reranker: RERANK_URL / RERANK_MODEL or Bailian.
// Usage: node replay-dense.ts <scenarios.json | scenarioDir> <outFile> [model=qwen3.7-flash] [reps=1]
//   env: BAILIAN_API_KEY (or OPENAI_API_KEY + REASONING for gpt-* models), DEEPSEEK_API_KEY, PA_EMBED_URL; PA_MEM_DIR picks the pa-memory copy (A/B old vs new code); SPLIT;
//   KEEP_DB=<dir> keeps every store after Dreaming (<scenario>-<rep>.db) for recall-dense.ts
import { appendFileSync, copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const [src, outFile, model = "qwen3.7-flash", repsArg = "1"] = process.argv.slice(2);
const memDir = resolve(import.meta.dirname, process.env.PA_MEM_DIR ?? "../pa-bundle/pa-memory");
const { PaMemory, createBailianChatLlm, createBailianEmbedder, createOpenAiChatLlm, createBailianQueryPlanner, createBailianReranker } = await import(pathToFileURL(join(memDir, "index.ts")).href);
const { localStamp } = await import(pathToFileURL(join(memDir, "dream-guards.ts")).href);
const SPLIT = process.env.SPLIT === "1";
const RECALL = process.env.RECALL === "1";
const { formatRecallBlock } = await import(pathToFileURL(join(memDir, "dreaming.ts")).href);
const plannerModel = process.env.PLANNER_MODEL ?? "qwen3.7-flash";
const recallDeps = RECALL
  ? {
      planner: plannerModel.startsWith("gpt-")
        ? createBailianQueryPlanner({ apiKey: process.env.OPENAI_API_KEY!, model: plannerModel, dialect: "openai", reasoningEffort: process.env.REASONING ?? "none" })
        : createBailianQueryPlanner({ apiKey: process.env.BAILIAN_API_KEY!, model: plannerModel, enableThinking: false }),
      reranker: process.env.RERANK_URL
        ? createBailianReranker({ apiKey: "local", model: process.env.RERANK_MODEL ?? "qwen3-reranker:4b-q8_0", endpoint: process.env.RERANK_URL })
        : createBailianReranker({ apiKey: process.env.BAILIAN_API_KEY!, model: "qwen3-rerank" }),
      maxStaticEntities: 400,
    }
  : {};
const scenarios: any[] = statSync(src).isDirectory()
  ? readdirSync(src).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(src, f), "utf8")))
  : JSON.parse(readFileSync(src, "utf8")).scenarios;
const rd = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const done = new Set(rd(outFile).map((x: any) => `${x.scenario}#${x.rep}`));
// gpt-* models go to OpenAI (OPENAI_API_KEY, REASONING=none|low|…), everything else to Bailian
const llm = model.startsWith("gpt-")
  ? createOpenAiChatLlm({ apiKey: process.env.OPENAI_API_KEY!, model, reasoningEffort: (process.env.REASONING ?? "none") as any })
  : createBailianChatLlm({ apiKey: process.env.BAILIAN_API_KEY!, model, enableThinking: false });
const HOUR: Record<string, number> = { teach: 10, reinforce: 14, change: 19 };
const DAY = "2026-11-25";
const dayOf = (si: number) => (SPLIT ? `2026-11-${23 + si}` : DAY);

/** Every fact row, dated the way recall shows it (said-at time when the code stores one, else the day it was written). */
function dumpFacts(dbPath: string) {
  const db = new DatabaseSync(dbPath);
  const cols = new Set((db.prepare("PRAGMA table_info(facts)").all() as any[]).map((c) => c.name));
  const rows = db.prepare(`SELECT text, valid_at, invalid_at, archived_at${cols.has("said_at") ? ", said_at, subject, aspect" : ""} FROM facts ORDER BY rid`).all() as any[];
  db.close();
  const line = (r: any) => `(${r.said_at ? "说于 " + localStamp(r.said_at, "Asia/Shanghai") : localStamp(r.valid_at, "Asia/Shanghai").slice(0, 10)}) ${r.text}`;
  return {
    live: rows.filter((r) => !r.invalid_at && !r.archived_at).map(line),
    replaced: rows.filter((r) => r.invalid_at).map((r) => "[已被新版本取代] " + line(r)),
    keys: rows.filter((r) => !r.invalid_at && r.subject).map((r) => `${r.subject}｜${r.aspect}`),
  };
}

async function check(facts: string[], q: string, gold: string[]): Promise<string> {
  const user = `【记忆库条目】\n${facts.map((f, i) => `${i + 1}. ${f}`).join("\n") || "（空）"}\n\n【问题】${q}\n【标准答案要点】\n${gold.map((g, i) => `${i + 1}. ${g}`).join("\n")}`;
  for (let a = 0; a < 3; a++) {
    const res = await fetch("https://api.deepseek.com/anthropic/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.DEEPSEEK_API_KEY!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: "deepseek-flash", max_tokens: 200, thinking: { type: "disabled" },
        system: "你检查一个记忆库是否保存了回答问题所需的信息。只看给出的记忆条目，判断能否仅凭它们推出【标准答案要点】的全部条目（同义表述算；“或”表示答出其一即可）。全部能推出输出 YES，只能推出一部分输出 PARTIAL，都推不出输出 NO。只输出这一个词。",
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

for (let rep = 1; rep <= Number(repsArg); rep++) {
  const jobs = scenarios.filter((s) => !done.has(`${s.id}#${rep}`)).map((sc) => async () => {
    const dbPath = join("/tmp", `rd-${process.pid}-${sc.id}-${rep}.db`);
    for (const s of ["", "-wal", "-shm"]) rmSync(dbPath + s, { force: true });
    const mem = new PaMemory({ dbPath, ...recallDeps, embedder: createBailianEmbedder({ apiKey: "local", model: process.env.PA_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.PA_EMBED_URL, queryInstruct: "Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: " }) });
    // one batch per night: all sessions on one day, or one session per day with SPLIT
    const nights = new Map<string, any[]>();
    for (const [si, s] of sc.sessions.entries()) for (const [mi, m] of s.messages.entries()) {
      const day = dayOf(si);
      const ts = new Date(`${day}T${String((HOUR[s.kind] ?? 12) + (SPLIT ? 0 : si)).padStart(2, "0")}:${String(mi * 5).padStart(2, "0")}:00+08:00`).toISOString();
      if (!nights.has(day)) nights.set(day, []);
      nights.get(day)!.push({ id: `${sc.id}-${si}-${mi}:u`, ts, role: "user", source: `dsh:${sc.id}-${si}`, trust: "user", text: m });
    }
    const t0 = Date.now();
    const statuses: string[] = [];
    let error: string | undefined;
    for (const [day, entries] of nights) {
      const r: any = await mem.runDreaming(entries, llm, new Date(`${day}T23:30:00+08:00`), { clearStaging: true, timeZone: "Asia/Shanghai" })
        .catch((e: unknown) => ({ status: "failed", error: String(e), newFacts: [] }));
      statuses.push(r.status);
      error ??= r.error;
    }
    const probes = sc.probes.filter((p: any) => p.gold?.length);
    // what the agent would actually get injected for each probe
    const blocks: Array<{ plain: string; prev: string }> = [];
    if (RECALL) for (const p of probes) {
      const hits: any[] = await mem.recall(p.q, { limit: 5 }).catch(() => []);
      const facts = hits.map((h) => h.fact);
      const prev = typeof mem.previousVersions === "function" ? mem.previousVersions(facts.filter((f: any) => !f.invalidAt).map((f: any) => f.id)) : new Map();
      blocks.push({ plain: formatRecallBlock(facts), prev: formatRecallBlock(facts, prev) });
    }
    const active = mem.listActiveFacts();
    const entities = active.map((f: any) => f.entities as string[]);
    const all = mem.listActiveFacts({ includeArchived: true }).length;
    mem.close();
    const dump = dumpFacts(dbPath);
    // KEEP_DB=<dir> keeps each store after Dreaming so recall-dense.ts can replay recall arms on identical stores
    if (process.env.KEEP_DB) copyFileSync(dbPath, join(process.env.KEEP_DB, `${sc.id}-${rep}.db`));
    for (const s of ["", "-wal", "-shm"]) rmSync(dbPath + s, { force: true });
    const facts = dump.live;
    const verdicts = await Promise.all(probes.map((p: any) => check(facts, p.q, p.gold)));
    const histVerdicts = dump.replaced.length
      ? await Promise.all(probes.map((p: any, i: number) => (verdicts[i] === "YES" ? "YES" : check([...facts, ...dump.replaced], p.q, p.gold))))
      : verdicts;
    const blockLines = (b: string) => b.split("\n").filter((l) => l.startsWith("- ") || l.startsWith("    · "));
    const recallKept = RECALL ? await Promise.all(probes.map((p: any, i: number) => check(blockLines(blocks[i]!.plain), p.q, p.gold))) : [];
    const recallPrev = RECALL
      ? await Promise.all(probes.map((p: any, i: number) => (blocks[i]!.prev === blocks[i]!.plain ? recallKept[i] : check(blockLines(blocks[i]!.prev), p.q, p.gold))))
      : [];
    const status = statuses.every((x) => x === "done" || x === "empty") ? "done" : statuses.join(",");
    appendFileSync(outFile, JSON.stringify({ scenario: sc.id, rep, model, split: SPLIT, status, error, ms: Date.now() - t0,
      facts, replaced: dump.replaced, keys: dump.keys, entities, archived: all - active.length,
      probes: probes.map((p: any, i: number) => ({ type: p.type, q: p.q, gold: p.gold, kept: verdicts[i], keptHist: histVerdicts[i],
        ...(RECALL ? { recallKept: recallKept[i], recallPrev: recallPrev[i], block: blocks[i]!.prev } : {}) })) }) + "\n");
    console.log(`${sc.id}#${rep} ${status} facts=${facts.length} replaced=${dump.replaced.length} kept=${verdicts.filter((v) => v === "YES").length}/${probes.length} hist=${histVerdicts.filter((v) => v === "YES").length}${RECALL ? ` recall=${recallKept.filter((v) => v === "YES").length} recall+prev=${recallPrev.filter((v) => v === "YES").length}` : ""}`);
  });
  // four scenarios at a time
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((j) => j()));
}

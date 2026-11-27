// Recall-only replay on stores kept by `KEEP_DB=<dir> replay-dense.ts`: the same Dreaming output for every arm, so only the
// reranker (and its score profile) differs. Plans are cached per scenario + query in <dbDir>/plans.json and shared by all
// arms, so every arm also sees the same planner directions. Each probe's injected block (limit 5) is judged by
// deepseek-flash as in replay-dense.ts: plain (recallKept) and with replaced versions (recallPrev).
// Usage: node recall-dense.ts <scenarios.json> <dbDir> <outFile> <arm>
//   env: RERANK_URL / RERANK_MODEL (self-hosted, else Bailian qwen3-rerank), RERANK_PROFILE=auto|raw (default auto: the
//   built-in profile for the model), OPENAI_API_KEY (planner: the default gpt-6-luna), BAILIAN_API_KEY, DEEPSEEK_API_KEY,
//   PA_EMBED_URL, PA_MEM_DIR
import { appendFileSync, copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [scFile, dbDir, outFile, arm] = process.argv.slice(2);
if (!scFile || !dbDir || !outFile || !arm) throw new Error("usage: recall-dense.ts <scenarios.json> <dbDir> <outFile> <arm>");
const memDir = resolve(import.meta.dirname, process.env.PA_MEM_DIR ?? "../pa-bundle/pa-memory");
const pa = await import(pathToFileURL(join(memDir, "index.ts")).href);
const { PaMemory, createBailianEmbedder, createBailianReranker, createDefaultQueryPlanner, formatRecallBlock } = pa;

const scenarios: any[] = JSON.parse(readFileSync(scFile, "utf8")).scenarios;
const planFile = join(dbDir, "plans.json");
const plans: Record<string, any> = existsSync(planFile) ? JSON.parse(readFileSync(planFile, "utf8")) : {};
const livePlanner = createDefaultQueryPlanner({ openaiApiKey: process.env.OPENAI_API_KEY, bailianApiKey: process.env.BAILIAN_API_KEY });
const reranker = process.env.RERANK_URL
  ? createBailianReranker({ apiKey: "local", model: process.env.RERANK_MODEL ?? "qwen3-reranker:4b-q8_0", endpoint: process.env.RERANK_URL, timeoutMs: 30000 })
  : createBailianReranker({ apiKey: process.env.BAILIAN_API_KEY!, model: "qwen3-rerank" });
const embedder = createBailianEmbedder({ apiKey: "local", model: process.env.PA_EMBED_MODEL ?? "qwen3-embedding:0.6b-q8_0", endpoint: process.env.PA_EMBED_URL, queryInstruct: "Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: " });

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
const blockLines = (b: string) => b.split("\n").filter((l) => l.startsWith("- ") || l.startsWith("    · "));

const dbs = readdirSync(dbDir).filter((f) => f.endsWith(".db")).sort();
for (const f of dbs) {
  const [, id, rep] = f.match(/^(.*)-(\d+)\.db$/)!;
  const sc = scenarios.find((s) => s.id === id);
  if (!sc) continue;
  const work = join("/tmp", `rcd-${process.pid}-${f}`);
  copyFileSync(join(dbDir, f), work);
  const planner = {
    model: livePlanner.model,
    async plan(q: string, ctx?: unknown) {
      const k = `${id}\u0001${q}`;
      plans[k] ??= await livePlanner.plan(q, ctx);
      return plans[k];
    },
  };
  const mem = new PaMemory({ dbPath: work, embedder, planner, reranker, maxStaticEntities: 400, ...(process.env.RERANK_PROFILE === "raw" ? { rerankProfile: null } : {}) });
  const probes = sc.probes.filter((p: any) => p.gold?.length);
  const blocks: Array<{ plain: string; prev: string; n: number }> = [];
  const t0 = Date.now();
  for (const p of probes) {
    const hits: any[] = await mem.recall(p.q, { limit: 5 }).catch((e: unknown) => (console.error("recall", id, String(e)), []));
    const facts = hits.map((h) => h.fact);
    const prev = mem.previousVersions(facts.filter((x: any) => !x.invalidAt).map((x: any) => x.id));
    blocks.push({ plain: formatRecallBlock(facts), prev: formatRecallBlock(facts, prev), n: facts.length });
  }
  const ms = Date.now() - t0;
  const calib = mem.rerankCalibration;
  mem.close();
  rmSync(work, { force: true });
  writeFileSync(planFile, JSON.stringify(plans));
  const recallKept = await Promise.all(probes.map((p: any, i: number) => check(blockLines(blocks[i]!.plain), p.q, p.gold)));
  const recallPrev = await Promise.all(probes.map((p: any, i: number) => (blocks[i]!.prev === blocks[i]!.plain ? recallKept[i] : check(blockLines(blocks[i]!.prev), p.q, p.gold))));
  appendFileSync(outFile, JSON.stringify({ arm, scenario: id, rep: Number(rep), calib, ms,
    probes: probes.map((p: any, i: number) => ({ type: p.type, q: p.q, recallKept: recallKept[i], recallPrev: recallPrev[i], hits: blocks[i]!.n, block: blocks[i]!.prev })) }) + "\n");
  console.log(`${arm} ${id}#${rep} recall=${recallKept.filter((v) => v === "YES").length}/${probes.length} +prev=${recallPrev.filter((v) => v === "YES").length} hits=${blocks.reduce((a, b) => a + b.n, 0)} ${ms}ms ${calib?.status}`);
}

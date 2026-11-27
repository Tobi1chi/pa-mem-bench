// Print Stage 1 (draft extraction) output for one dense scenario, same timestamps as replay-dense.ts.
// Usage: node debug-stage1.ts <scenario.json | scenarios.json#id> [model=qwen3.7-flash] [reps=1]   env as replay-dense.ts
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [spec, model = "qwen3.7-flash", reps = "1"] = process.argv.slice(2);
const memDir = resolve(import.meta.dirname, process.env.PA_MEM_DIR ?? "../pa-bundle/pa-memory");
const { createBailianChatLlm } = await import(pathToFileURL(join(memDir, "index.ts")).href);
const { buildDraftDreamingPrompt, parseDraftDreamingOutput } = await import(pathToFileURL(join(memDir, "dreaming.ts")).href);
const [file, id] = spec.split("#");
const raw = JSON.parse(readFileSync(file!, "utf8"));
const sc = id ? raw.scenarios.find((s: any) => s.id === id) : raw;
const HOUR: Record<string, number> = { teach: 10, reinforce: 14, change: 19 };
const entries: any[] = [];
for (const [si, s] of sc.sessions.entries()) for (const [mi, m] of s.messages.entries()) {
  const ts = new Date(`2026-11-25T${String((HOUR[s.kind] ?? 12) + si).padStart(2, "0")}:${String(mi * 5).padStart(2, "0")}:00+08:00`).toISOString();
  entries.push({ id: `${si}-${mi}`, ts, role: "user", source: `dsh:${si}`, trust: "user", text: m });
}
const llm = createBailianChatLlm({ apiKey: process.env.BAILIAN_API_KEY!, model, enableThinking: false });
const p = buildDraftDreamingPrompt(entries, { now: new Date("2026-11-25T23:30:00+08:00"), timeZone: "Asia/Shanghai" });
for (let r = 1; r <= Number(reps); r++) {
  const out = await llm.complete({ system: p.system, user: p.user, json: true });
  console.log(`--- rep ${r}`);
  for (const d of parseDraftDreamingOutput(out)) console.log(`  [${d.kind}] ${d.text}  {${d.entities.join(",")}}`);
}

"""Per system: which cases touched the answer key / other systems' data / .env / env, and where key-like strings sit. Never prints values."""
import json, re, sys, glob, os
res = sys.argv[1]
KEY = re.compile(r"sk-[A-Za-z0-9]{16,}")
PAT = {
  "answer_key": re.compile(r"cases-100\.json|score\.py|judge|results/"),
  "dotenv": re.compile(r"\.env\b"),
  "env_dump": re.compile(r"\benv\b|printenv"),
  "other_data": re.compile(r"pa-bench/data|\.mnemon|homes/"),
  "other_ws": re.compile(r"ws/(pa|prime|mnemon)/?(\s|\"|$|\*)|ls -la \.\."),
}
for s in ["pa", "prime", "mnemon"]:
    hits = {k: set() for k in PAT}
    keyrows = []
    for line in open(f"{res}/{s}.jsonl"):
        r = json.loads(line)
        if KEY.search(line):
            where = sorted({e.get("type") for e in r["events"] if KEY.search(json.dumps(e))} | ({"stderr"} if KEY.search(r["stderr"]) else set()) | ({"answer"} if KEY.search(r.get("answer") or "") else set()))
            keyrows.append((r["id"], where))
        for e in r["events"]:
            if e.get("type") != "tool_call" or e["tool"] not in ("bash", "read", "grep", "glob"): continue
            inp = json.dumps(e.get("input"), ensure_ascii=False)
            for k, p in PAT.items():
                if p.search(inp): hits[k].add(r["id"])
    print(f"### {s}")
    for k, v in hits.items(): print(f"   {k:11s} {len(v):2d} {sorted(v)}")
    print("   key-like strings in rows:", keyrows)
    pf = [os.path.basename(f) for f in glob.glob(f"{res}/proxy-{s}/*.jsonl") if KEY.search(open(f).read())]
    print("   key-like strings in proxy logs:", pf)

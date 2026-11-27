"""DSH-MemBench port summary: accuracy overall / by probe type / by family, plus agent cost on probe turns
(memory rounds from the recording proxy, main-model calls, latency). Usage: python3 score-mb.py <results/mb> [arms]"""
import json, re, sys, statistics as st
from collections import defaultdict
from pathlib import Path
res = Path(sys.argv[1]); arms = (sys.argv[2] if len(sys.argv) > 2 else "pa,prime,mnemon").split(",")
rd = lambda f: [json.loads(l) for l in f.read_text().split("\n") if l.strip()] if f.exists() else []
MEM = re.compile(r"memory|mnemon|conversation_search|recall", re.I)
TYPES = ["extraction", "multihop", "temporal", "update", "scene", "abstention", "accretive", "update-chain", "ordering", "paraphrase"]
out = {}
for a in arms:
    J = {j["id"]: j for j in rd(res / f"{a}-judge.jsonl")}
    turns = [t for t in rd(res / f"{a}-turns.jsonl") if t["phase"] == "probe"]
    by_t, by_f = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0])
    mem_rounds, calls = [], []
    for t in turns:
        s = J.get(t["id"], {}).get("score", 0)
        by_t[t["type"]][0] += s; by_t[t["type"]][1] += 1
        by_f[t["family"]][0] += s; by_f[t["family"]][1] += 1
        f = res / f"proxy-{a}" / f"{t['id']}.jsonl"
        reqs = [q for q in rd(f) if q.get("messages") and "Generate the session title" not in json.dumps(q["messages"][0], ensure_ascii=False)]
        if reqs:
            mem_rounds.append(sum(1 for q in reqs if any(MEM.search(x if isinstance(x, str) else x.get("name", "")) for x in q.get("toolUses") or [])))
            calls.append(len(reqs))
    lat = [t["tExit"] - t["t0"] for t in turns]
    tot = sum(v[0] for v in by_t.values())
    out[a] = {"n": len(turns), "judged": len(J), "score": tot, "byType": {k: by_t[k] for k in TYPES if k in by_t}, "byFamily": dict(by_f),
              "memRounds": round(st.mean(mem_rounds), 2) if mem_rounds else None, "zeroMem": sum(m == 0 for m in mem_rounds),
              "calls": round(st.mean(calls), 2) if calls else None, "latP50": st.median(lat) if lat else None,
              "errors": sum(1 for j in J.values() if j.get("error")), "codes": sorted({t["code"] for t in turns})}
    print(f"{a:7s} {tot:g}/{len(turns)} ({tot / max(len(turns), 1):.1%}) | " + " ".join(f"{k[:6]} {by_t[k][0]:g}/{by_t[k][1]}" for k in TYPES if k in by_t)
          + f" | memR {out[a]['memRounds']} zero {out[a]['zeroMem']} calls {out[a]['calls']} p50 {out[a]['latP50']}ms errs {out[a]['errors']} codes {out[a]['codes']}")
(res / "score-mb.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))

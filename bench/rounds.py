"""Agent rounds split by purpose, from the recording proxy logs.
memory rounds = main-model calls whose response asked for a memory tool; other rounds = calls that asked for any
other tool (bash, web_search, ...); the final answer call is the remaining one. Also: share of turns answered with
zero memory rounds (straight from injected context). Usage: python3 rounds.py <results_dir> [systems]"""
import json, re, sys, statistics as st
from pathlib import Path
res = Path(sys.argv[1]); S = (sys.argv[2] if len(sys.argv) > 2 else "pa,patool,prime,mnemon").split(",")
MEM = re.compile(r"memory|mnemon", re.I)
score = {(r["system"], r["id"]): r for r in json.loads((res / "score.json").read_text())["rows"]}
out = {}
for s in S:
    rows = []
    for f in sorted((res / f"proxy-{s}").glob("*.jsonl")):
        reqs = [json.loads(l) for l in f.read_text().split("\n") if l.strip()]
        reqs = [q for q in reqs if q.get("messages") and "Generate the session title" not in json.dumps(q["messages"][0], ensure_ascii=False)]
        mem = sum(1 for q in reqs if any(MEM.search(t if isinstance(t, str) else t.get("name", "")) for t in q.get("toolUses") or []))
        oth = sum(1 for q in reqs if (q.get("toolUses") or []) and not any(MEM.search(t if isinstance(t, str) else t.get("name", "")) for t in q["toolUses"]))
        sr = score.get((s, f.stem))
        rows.append({"id": f.stem, "mem": mem, "other": oth, "total": len(reqs), "judge": sr and sr["judge"], "subtype": sr and sr["subtype"]})
    pos = [r for r in rows if r["subtype"] != "tech_no_memory"]
    out[s] = rows
    print(f"{s:7s} n={len(rows)} memory rounds avg {st.mean(r['mem'] for r in pos):.2f} median {st.median(r['mem'] for r in pos)}"
          f" | zero-memory-round turns {sum(r['mem']==0 for r in pos)}/{len(pos)} (correct {sum(r['mem']==0 and r['judge']=='correct' for r in pos)})"
          f" | other-tool rounds avg {st.mean(r['other'] for r in pos):.2f} | total median {st.median(r['total'] for r in pos)}")
(res / "rounds.json").write_text(json.dumps(out, ensure_ascii=False))

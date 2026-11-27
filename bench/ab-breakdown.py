"""Before/after breakdown for one results dir with two pa arms: memory rounds, total model calls and judge score
per subtype, plus verdict changes. Needs score.json and rounds.json (score.py, rounds.py).
Usage: python3 ab-breakdown.py <results_dir> [old,new]"""
import json, sys, statistics as st
from pathlib import Path
res = Path(sys.argv[1]); old, new = (sys.argv[2] if len(sys.argv) > 2 else "paold,pa").split(",")
R = json.loads((res / "rounds.json").read_text()); S = json.loads((res / "score.json").read_text())["rows"]
sc = {"correct": 1, "partial": .5, "wrong": 0}
J = {(r["system"], r["id"]): r for r in S}
subs = sorted({r["subtype"] for r in R[new]})
for sub in subs + ["ALL"]:
    line = f"{sub:24s}"
    for s in (old, new):
        rows = [r for r in R[s] if sub == "ALL" or r["subtype"] == sub]
        line += (f" {s}: mem {st.mean(r['mem'] for r in rows):.2f} calls {st.mean(r['total'] for r in rows):.2f}"
                 f" score {sum(sc[J[(s, r['id'])]['judge']] for r in rows):.1f}/{len(rows)} |")
    print(line)
print("verdict changes:", [(r["id"], J[(old, r["id"])]["judge"], J[(new, r["id"])]["judge"]) for r in R[new]
                           if J[(old, r["id"])]["judge"] != J[(new, r["id"])]["judge"]])
for s in (old, new):
    rows = [J[(s, r["id"])] for r in R[s]]
    print(s, "input tok p50", st.median(r["input_tokens"] for r in rows), "| turn ms p50", st.median(r["turn_ms"] for r in rows))

"""Compare replay-dense outputs: kept (YES=1, PARTIAL=0.5) per rep, per probe type, facts/archived per scenario.
Usage: python3 cmp-dense.py a.jsonl b.jsonl ..."""
import json, re, sys
from pathlib import Path
from collections import defaultdict

# stale: an update probe whose old value still sits in a live fact that is not written as a before/after trajectory
TRAJ = re.compile(r"原|之前|以前|改|换|不再|后来|现在")
def scen_stale(path):
    src = Path(__file__).with_name("dense-dev.json")
    if not src.exists(): return {}
    return {(sc["id"], p["q"]): p.get("stale", []) for sc in json.load(open(src, encoding="utf8"))["scenarios"] for p in sc["probes"]}
STALE = scen_stale(None)

for path in sys.argv[1:]:
    rows = [json.loads(l) for l in open(path, encoding="utf8") if l.strip()]
    by_rep, by_type, nf, arch, fail = defaultdict(lambda: [0, 0, 0]), defaultdict(lambda: [0.0, 0]), [], 0, 0
    hist, nrep = defaultdict(int), 0
    stale_hits, stale_n = 0, 0
    rec, recp = defaultdict(int), defaultdict(int)
    for r in rows:
        nf.append(len(r["facts"])); arch += r["archived"]; fail += r["status"] not in ("ok", "done")
        for p in r["probes"]:
            toks = STALE.get((r["scenario"], p["q"]), [])
            if not toks: continue
            stale_n += 1
            stale_hits += any(t in f and not TRAJ.search(f) for f in r["facts"] for t in toks)
        for p in r["probes"]:
            y = p["kept"] == "YES"; h = p["kept"] == "PARTIAL"
            by_rep[r["rep"]][0] += y; by_rep[r["rep"]][1] += h; by_rep[r["rep"]][2] += 1
            by_type[p["type"]][0] += y + 0.5 * h; by_type[p["type"]][1] += 1
            hist[r["rep"]] += p.get("keptHist", p["kept"]) == "YES"
            rec[r["rep"]] += p.get("recallKept") == "YES"; recp[r["rep"]] += p.get("recallPrev") == "YES"
    reps = " ".join(f"rep{k}: YES {v[0]}/{v[2]} (+{v[1]} partial, with history {hist[k]})" for k, v in sorted(by_rep.items()))
    types = " ".join(f"{t[:6]} {s:g}/{n}" for t, (s, n) in sorted(by_type.items()))
    if any(rec.values()): reps += "\n  auto-recall: " + " ".join(f"rep{k}: {rec[k]} (+previous versions {recp[k]})" for k in sorted(rec))
    print(f"{path}\n  {reps}\n  {types}\n  facts/scenario avg {sum(nf)/max(len(nf),1):.1f}  replaced avg {sum(len(r.get('replaced', [])) for r in rows)/max(len(rows),1):.1f}  archived {arch}  failed runs {fail}  stale-live {stale_hits}/{stale_n}")

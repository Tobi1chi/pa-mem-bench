"""Summarise stress-days.ts outputs side by side: checkpoints, invalidations, guard rejections.
Usage: python3 cmp-days.py days-a.jsonl days-b.jsonl ... [--inv]   (--inv also lists every invalidation)"""
import json, sys
from collections import Counter

paths = [a for a in sys.argv[1:] if not a.startswith("--")]
for path in paths:
    rows = [json.loads(l) for l in open(path, encoding="utf8") if l.strip()]
    days = [r for r in rows if r["kind"] != "checkpoint"]
    print(path)
    print(f"  runs {len(days)}  ok {sum(r['status'] in ('ok', 'done') for r in days)}  new facts {sum(len(r['newFacts']) for r in days)}")
    for c in (r for r in rows if r["kind"] == "checkpoint"):
        u, e, n = c["updates"], c["exceptions"], c["news"]
        print(f"  day {c['day']:>2}: active {c['active']} stored {sum(x['stored'] for x in u)}/{len(u)} stale {sum(bool(x['staleActive']) for x in u)}"
              f" recallNew {sum(x['recallNew'] for x in u)}/{len(u)} habits {sum(x['kept'] for x in e)}/{len(e)}"
              f" news {sum(x['stored'] for x in n)}/{len(n)} newsRecall {sum(x['recall'] for x in n)}/{len(n)}"
              + (f" nearDup {c['nearDup']}" if "nearDup" in c else "")
              + (f" stale: {[x['chain'] for x in u if x['staleActive']]}" if any(x["staleActive"] for x in u) else ""))
    inv = [(r["day"], i) for r in days for i in r.get("invalidated") or []]
    rej = Counter(x.get("reason", "?") for r in days for x in r.get("rejected") or [])
    print(f"  invalidated {len(inv)}  rejected {dict(rej)}")
    if "--inv" in sys.argv:
        for d, i in inv:
            print(f"    d{d} {json.dumps(i, ensure_ascii=False)[:220]}")
        for r in days:
            for x in r.get("rejected") or []:
                print(f"    REJ d{r['day']} {json.dumps(x, ensure_ascii=False)[:220]}")

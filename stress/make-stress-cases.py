# Agent spot-check cases from the stress probes: same questions asked against the core-only store and the
# core + 5000 stream store. The judge library is the 65 core facts: stream facts are about other people and
# never hold an answer (generate-stress.py bans the abstain tokens from them), and listing 5000 of them per
# judge call would cost far more than the turns.
import json, sys
d = json.load(open(sys.argv[1]))
pick = {"direct": 6, "chain_current": 7, "needle": 5, "implicit_constraint": 8, "aggregation": 4, "abstain": 4}
seen, cases = {}, []
for p in d["probes"]:
    st = p["subtype"]
    if seen.get(st, 0) >= pick.get(st, 0):
        continue
    seen[st] = seen.get(st, 0) + 1
    cases.append({"id": "ST-" + p["id"], "persona": "stress", "subtype": st, "query": p["query"],
                  "expectedFactIds": p["gold"], "mustNotRecall": p["stale"] + p["trap"]})
json.dump({"description": "stress spot-check: stress-data.json probes, judge library = core facts",
           "personas": {"stress": d["core"]}, "cases": cases}, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)
print(len(cases), seen)

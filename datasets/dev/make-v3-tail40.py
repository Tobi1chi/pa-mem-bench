"""Dev subset (NOT a hold-out): ~40 v3 cases with the static directory capped at 60 entities,
so most targets fall outside the planner's directory. Used to iterate on long-tail hints cheaply.

Input: v3-offdir60-classes.json — v3 cases whose expected facts are all outside a 60-entity
directory, flagged by whether the current lexical tail scan surfaces them (from tail-diag60).
"""
import json, random
from pathlib import Path

here = Path(__file__).parent
v3 = json.loads((here.parent / "memory-dataset-v3-600.json").read_text())
cls = json.loads((here / "v3-offdir60-classes.json").read_text())
cases = {c["id"]: c for c in v3["cases"]}
plain = lambda c: not any(k in c for k in ("userReply", "followUpQuery", "sessionBQuery", "sessionA"))
rng = random.Random(7)

def pick(pool, n):
    pool = sorted(pool)
    return rng.sample(pool, min(n, len(pool)))

chosen = []
quota_miss = {"recall_implicit": 8, "aggregation": 4, "multi_intent_cross_domain": 4, "update_and_correction": 2, "multi_hop": 1}
quota_hit = {"recall_direct": 4, "recall_implicit": 3, "multi_intent_cross_domain": 2, "update_and_correction": 1}
for hinted, quota in ((False, quota_miss), (True, quota_hit)):
    for cat, n in quota.items():
        pool = [x["id"] for x in cls if x["category"] == cat and x["hinted"] == hinted and plain(cases[x["id"]])]
        chosen += pick(pool, n)
for cat, n in {"abstention_hard_negative": 6, "tech_overlap_negative": 3, "negative_no_recall": 2}.items():
    chosen += pick([c["id"] for c in v3["cases"] if c["category"] == cat and plain(c)], n)

out = {k: v for k, v in v3.items() if k != "cases"}
out["version"] = "v3-tail40-dev"
out["description"] = "Dev subset of v3 (tuned on): static directory capped at 60 to stress off-directory tail hints."
out["config"] = {"maxStaticEntities": 60}
out["cases"] = [{**cases[i], "split": "dev"} for i in sorted(chosen)]
(here / "memory-dataset-v3-tail40.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(out["cases"]))

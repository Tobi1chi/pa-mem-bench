"""~100 hard cases for the cross-plugin comparison, drawn only from the frozen hold-outs H1/H2
(pa-memory was never tuned on them). Correction/digest cases are excluded (they need Dreaming).
Each case keeps its persona so every system is loaded with that persona's facts only."""
import json, random
from pathlib import Path

ev = Path(__file__).resolve().parent.parent
rng = random.Random(20261126)
plain = lambda c: not any(k in c for k in ("userReply", "digest", "followUpQuery", "expectedCorrections"))

def load(name):
    return json.loads((ev / name).read_text())

h1, h2 = load("memory-dataset-holdout-h1.json"), load("memory-dataset-holdout-h2.json")
picked = []
h2_quota = {"tail_hint": 12, "state_change": 12, "history": 5, "multi_intent": 15, "aggregation": 7,
            "constraint_violation": 10, "abstention": 12, "tech_negative": 8, "chitchat": 2}
for sub, n in h2_quota.items():
    pool = sorted((c for c in h2["cases"] if c.get("subtype") == sub and plain(c)), key=lambda c: c["id"])
    picked += [{**c, "persona": "h2"} for c in rng.sample(pool, min(n, len(pool)))]
h1_quota = {"recall_implicit": 8, "multi_hop": 5, "abstention_hard_negative": 4}
for cat, n in h1_quota.items():
    pool = sorted((c for c in h1["cases"] if c["category"] == cat and plain(c)), key=lambda c: c["id"])
    picked += [{**c, "persona": "h1", "subtype": c.get("subtype") or cat} for c in rng.sample(pool, n)]

out = {
    "description": "Cross-plugin comparison set (hold-out only).",
    "personas": {"h1": h1["seedFacts"], "h2": h2["seedFacts"]},
    "cases": picked,
}
(Path(__file__).parent / "cases-100.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
from collections import Counter
print(len(picked), Counter(c["subtype"] for c in picked))

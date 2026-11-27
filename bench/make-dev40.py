"""cases-dev40.json for the DSH agent runs: the 40-case v3 dev subset (tuned on, not a hold-out)
with the full v3 persona library, in the same shape as cases-100.json."""
import json
from pathlib import Path
ev = Path(__file__).resolve().parent.parent
dev = json.loads((ev / "dev" / "memory-dataset-v3-tail40.json").read_text())
v3 = json.loads((ev / "memory-dataset-v3-600.json").read_text())
out = {
    "description": "v3 dev subset (40 cases) for DSH agent A/B runs.",
    "config": dev["config"],
    "personas": {"v3": v3["seedFacts"]},
    "cases": [{**c, "persona": "v3", "subtype": c["category"]} for c in dev["cases"]],
}
(Path(__file__).parent / "cases-dev40.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(out["cases"]), len(out["personas"]["v3"]))

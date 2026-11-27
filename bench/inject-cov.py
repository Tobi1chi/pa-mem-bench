"""How much of the needed evidence the automatic injection already delivered: for each positive case, whether all
expected facts were in the FIRST main-model request (before any tool call), and whether the agent still called a
memory tool. Usage: python3 inject-cov.py <results_dir> <cases.json> [systems]"""
import json, re, sys
from pathlib import Path
res, cases_f = Path(sys.argv[1]), Path(sys.argv[2])
S = (sys.argv[3] if len(sys.argv) > 3 else "pa,prime").split(",")
data = json.loads(cases_f.read_text()); cases = {c["id"]: c for c in data["cases"]}
facts = {p: {f["id"]: f for f in fs} for p, fs in data["personas"].items()}
norm = lambda s: re.sub(r"[\s\W_]+", "", s, flags=re.UNICODE).lower()
MEM = re.compile(r"memory|mnemon", re.I)
for s in S:
    full = full_still = part = 0; n = 0
    for f in sorted((res / f"proxy-{s}").glob("*.jsonl")):
        c = cases[f.stem]; exp = c.get("expectedFactIds") or []
        if not exp: continue
        reqs = [json.loads(l) for l in f.read_text().split("\n") if l.strip()]
        reqs = [q for q in reqs if q.get("messages") and "Generate the session title" not in json.dumps(q["messages"][0], ensure_ascii=False)]
        if not reqs: continue
        n += 1
        ctx = norm(json.dumps({"s": reqs[0].get("system"), "m": reqs[0]["messages"]}, ensure_ascii=False))
        lib = facts[c["persona"]]
        hit = [fid for fid in exp if norm(lib[fid]["text"]) in ctx]
        called = any(MEM.search(t if isinstance(t, str) else t.get("name", "")) for q in reqs for t in q.get("toolUses") or [])
        if len(hit) == len(exp):
            full += 1; full_still += called
        elif hit: part += 1
    print(f"{s:7s} positive cases {n}: all expected facts injected up front {full} (agent still called a memory tool in {full_still}), partly injected {part}")

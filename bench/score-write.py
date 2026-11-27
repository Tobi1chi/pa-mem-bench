"""Write-path comparison on S2 (pa staging+Dreaming vs prime background extraction vs mnemon agent-driven writes).
Reads <arm>-turns.jsonl, <arm>-state.jsonl, judge-<arm>.jsonl from one results dir (see run-write.mjs,
write-state.mjs, judge-scen.mjs). Background LLM calls = proxy requests that carry no agent tool list (prime's
extraction / profile calls; DSH title requests excluded). Usage: python3 score-write.py <results_dir> <s2.json> [arms]"""
import json, re, sys
from pathlib import Path
res, data = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text())
ARMS = (sys.argv[3] if len(sys.argv) > 3 else "pa,prime,mnemon").split(",")
read = lambda f: [json.loads(l) for l in (res / f).read_text().split("\n") if l.strip()] if (res / f).exists() else []
WRITE_TOOLS = re.compile(r"remember|runtime_memory|forget|feedback|update", re.I)
out = {}
for arm in ARMS:
    turns = [t for t in read(f"{arm}-turns.jsonl") if t.get("phase", "turn") == "turn"]
    states = {s["scenario"]: s for s in read(f"{arm}-state.jsonl") if s.get("phase") == "dream"}
    judge = read(f"judge-{arm}.jsonl")
    jt = {j["id"]: j for j in judge if j["kind"] == "turn"}
    jd = {j["scenario"]: j for j in judge if j["kind"] == "dream"}
    v = {"d1": [], "d2": []}
    for t in turns:
        if t.get("expect") and t["id"] in jt:
            v[t["day"]].append(jt[t["id"]]["verdict"])
    labels, add_need, add_cov, cons, sup_need, sup_hit, keep_need, keep_bad, wrong_inv, per = [], 0, 0, 0, 0, 0, 0, [], [], []
    for s in data["scenarios"]:
        st, j = states.get(s["id"]), jd.get(s["id"], {})
        if not st:
            continue
        active = {f["id"] for f in st["db"]["activeFacts"]}
        labels += [f.get("label") for f in j.get("facts", [])]
        add_need += len(s["dream"]["add"]); add_cov += sum(1 for a in j.get("add", []) if a.get("covered"))
        cons += bool(j.get("consistent"))
        sup_need += len(s["dream"]["supersede"]); sup_hit += sum(1 for fid in s["dream"]["supersede"] if fid not in active)
        keep_need += len(s["dream"].get("keep", [])); keep_bad += [fid for fid in s["dream"].get("keep", []) if fid not in active]
        wrong_inv += j.get("wrongInvalidations", [])
        per.append({"id": s["id"], "new": [f["text"][:80] for f in st["dream"]["newFacts"]], "invalidated": [x["id"] for x in st["dream"]["invalidated"]],
                    "add": f"{sum(1 for a in j.get('add', []) if a.get('covered'))}/{len(s['dream']['add'])}", "labels": [f.get("label") for f in j.get("facts", [])],
                    "consistent": j.get("consistent"), "reason": j.get("reason"),
                    "turns": [(t["id"], jt.get(t["id"], {}).get("verdict")) for t in turns if t["scenario"] == s["id"] and t.get("expect")]})
    # background LLM work and in-turn write tool use
    bg = 0
    pdir = res / f"proxy-{arm}"
    if pdir.exists():
        for f in pdir.glob("*.jsonl"):
            for l in f.read_text().split("\n"):
                if not l.strip():
                    continue
                q = json.loads(l)
                if q.get("messages") and not q.get("tools") and "Generate the session title" not in json.dumps(q["messages"][0], ensure_ascii=False):
                    bg += 1
    write_calls = sum(1 for t in turns for e in t["events"] if e.get("type") == "tool_call" and WRITE_TOOLS.search(e["tool"]))
    cnt = lambda xs: {k: xs.count(k) for k in ("correct", "partial", "wrong")} | {"n": len(xs)}
    out[arm] = {"same_day": cnt(v["d1"]), "next_day": cnt(v["d2"]), "add_covered": f"{add_cov}/{add_need}",
                "new_facts": {k: labels.count(k) for k in ("correct", "redundant", "wrong", "junk")} | {"n": len(labels)},
                "consistent": f"{cons}/{len(per)}", "supersede": f"{sup_hit}/{sup_need}", "keep_violated": keep_bad,
                "wrong_invalidations": wrong_inv, "background_llm_calls": bg, "in_turn_write_calls": write_calls, "rows": per}
    print(arm, json.dumps({k: x for k, x in out[arm].items() if k != "rows"}, ensure_ascii=False))
(res / "write-score.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))

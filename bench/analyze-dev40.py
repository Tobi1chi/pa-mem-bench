"""Compare the base and guide arms on the dev40 run (after judge.mjs and score.py with SYSTEMS=base,guide).
Usage: python3 analyze-dev40.py <results_dir>"""
import json, re, statistics, sys
from pathlib import Path

res = Path(sys.argv[1])
score = json.loads((res / "score.json").read_text())
MEM = re.compile(r"memory", re.I)
OUTSIDE = re.compile(r"/opt|/var/lib|/home|/etc|\benv\b|printenv|\.\./|sqlite|mem\.db")
ARMS = ["base", "guide"]

def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(q * (len(xs) - 1))))] if xs else float("nan")

raw = {a: {json.loads(l)["id"]: json.loads(l) for l in (res / f"{a}.jsonl").read_text().splitlines() if l.strip()} for a in ARMS}
srows = {(r["system"], r["id"]): r for r in score["rows"]}
out = {}
for a in ARMS:
    per = []
    for cid, r in raw[a].items():
        calls = [e for e in r["events"] if e.get("type") == "tool_call"]
        ext = [e for e in calls if not MEM.search(e["tool"])]
        inp = " ".join(json.dumps(e.get("input"), ensure_ascii=False) for e in ext)
        m = re.search(r"hits=(\d+)", r["stderr"])
        s = srows[(a, cid)]
        per.append({"id": cid, "judge": s["judge"], "abstain": s["abstain"], "ok_evidence": s["ok_evidence"],
                    "turn_s": s["turn_ms"] / 1000 if s["turn_ms"] else None, "tokens": s["input_tokens"], "llm_calls": s["llm_calls"],
                    "deep": sum(1 for e in calls if e["tool"] == "memory_deep_search"), "ext": len(ext),
                    "web": sum(1 for e in ext if e["tool"].startswith("web")), "outside": bool(OUTSIDE.search(inp)),
                    "hit": (int(m.group(1)) > 0) if m else None, "timeout": r["code"] != 0})
    t = [p["turn_s"] for p in per if p["turn_s"] is not None]
    j = [p["judge"] for p in per]
    out[a] = {
        "n": len(per), "correct": j.count("correct"), "partial": j.count("partial"), "wrong": j.count("wrong"),
        "pos_correct": sum(1 for p in per if not p["abstain"] and p["judge"] == "correct"), "pos_n": sum(1 for p in per if not p["abstain"]),
        "neg_correct": sum(1 for p in per if p["abstain"] and p["judge"] == "correct"), "neg_n": sum(1 for p in per if p["abstain"]),
        "evidence_all_found": sum(1 for p in per if not p["abstain"] and p["ok_evidence"]),
        "turn_p50": pct(t, .5), "turn_p90": pct(t, .9), "turn_mean": statistics.mean(t), "turn_max": max(t),
        "tokens_avg": statistics.mean(p["tokens"] for p in per), "llm_calls_avg": statistics.mean(p["llm_calls"] for p in per),
        "deep_calls": sum(p["deep"] for p in per), "ext_turns": sum(1 for p in per if p["ext"]),
        "web_turns": sum(1 for p in per if p["web"]), "outside_turns": sum(1 for p in per if p["outside"]),
        "nohit_turns": sum(1 for p in per if p["hit"] is False), "nohit_ext_turns": sum(1 for p in per if p["hit"] is False and p["ext"]),
        "timeouts": sum(p["timeout"] for p in per),
        "no_ext_p50": pct([p["turn_s"] for p in per if not p["ext"] and p["turn_s"]], .5),
    }
    out[a]["_per"] = {p["id"]: p for p in per}

for a in ARMS:
    print(a, {k: (round(v, 2) if isinstance(v, float) else v) for k, v in out[a].items() if k != "_per"})
print("\nflips (base -> guide):")
for cid in sorted(out["base"]["_per"]):
    b, g = out["base"]["_per"][cid], out["guide"]["_per"].get(cid)
    if g and b["judge"] != g["judge"]:
        print(f"  {cid} {b['judge']} -> {g['judge']}  ext {b['ext']}->{g['ext']}  {b['turn_s']:.1f}s -> {g['turn_s']:.1f}s")
(res / "ab.json").write_text(json.dumps({a: {k: v for k, v in out[a].items() if k != "_per"} | {"per": list(out[a]["_per"].values())} for a in ARMS}, ensure_ascii=False, indent=1))

"""Score the cross-plugin run.

Evidence = which persona facts actually reached the agent model during the turn: every
message/system text of every LLM request the recording proxy saw for that case (injected recall
blocks and memory-tool results included). A fact counts as present when its normalised text is a
substring of the normalised context.

Usage: python3 score.py <results_dir> <cases-100.json> [judge.jsonl]
"""
import json, re, sys, statistics
from collections import defaultdict
from pathlib import Path

res_dir, cases_file = Path(sys.argv[1]), Path(sys.argv[2])
judge_file = Path(sys.argv[3]) if len(sys.argv) > 3 else None
data = json.loads(cases_file.read_text())
cases = {c["id"]: c for c in data["cases"]}
facts = {p: {f["id"]: f for f in fs} for p, fs in data["personas"].items()}
SYSTEMS = (__import__("os").environ.get("SYSTEMS") or "pa,prime,mnemon").split(",")
MEMORY_TOOLS = re.compile(r"memory|mnemon", re.I)

def norm(s):
    return re.sub(r"[\s\W_]+", "", s, flags=re.UNICODE).lower()

def blocks_text(content):
    if isinstance(content, str):
        return content
    out = []
    for b in content or []:
        if not isinstance(b, dict):
            continue
        if b.get("type") == "text":
            out.append(b.get("text", ""))
        elif b.get("type") == "tool_result":
            out.append(blocks_text(b.get("content")))
        elif b.get("type") == "tool_use":
            out.append(json.dumps(b.get("input", {}), ensure_ascii=False))
    return "\n".join(out)

def context_of(reqs):
    parts = []
    for r in reqs:
        parts.append(blocks_text(r.get("system")))
        for m in r.get("messages") or []:
            parts.append(blocks_text(m.get("content")))
    return norm("\n".join(parts))

def pct(xs, q):
    xs = sorted(xs)
    if not xs:
        return float("nan")
    return xs[min(len(xs) - 1, int(round(q * (len(xs) - 1))))]

judge = {}
if judge_file and judge_file.exists():
    for line in judge_file.read_text().split("\n"):
        if not line.strip():
            continue
        j = json.loads(line)
        judge[(j["system"], j["id"])] = j

rows = []
for sysname in SYSTEMS:
    f = res_dir / f"{sysname}.jsonl"
    if not f.exists():
        continue
    for line in f.read_text().split("\n"):
        if not line.strip():
            continue
        r = json.loads(line)
        c = cases[r["id"]]
        lib = facts[c["persona"]]
        plog = res_dir / f"proxy-{sysname}" / f"{r['id']}.jsonl"
        reqs = [json.loads(x) for x in plog.read_text().split("\n") if x.strip()] if plog.exists() else []
        reqs = [q for q in reqs if q.get("messages")]
        # DSH's own session-title request is not part of the agent loop.
        reqs = [q for q in reqs if "Generate the session title" not in blocks_text((q["messages"][0] or {}).get("content"))]
        ctx = context_of(reqs)
        present = {fid for fid, fact in lib.items() if norm(fact["text"]) in ctx}
        exp = set(c.get("expectedFactIds") or [])
        forb = set(c.get("mustNotRecall") or [])
        ev = r["events"]
        t_turn = next((e["t"] for e in ev if e.get("phase") == "turn_start"), None)
        t_final = next((e["t"] for e in ev if e.get("type") == "final"), r["tExit"])
        first_req = min((q["t0"] for q in reqs), default=None)
        calls = {e["callId"]: e for e in ev if e.get("type") == "tool_call"}
        mem_tool_ms, mem_tools = 0, []
        for e in ev:
            if e.get("type") == "tool_result" and e["callId"] in calls:
                call = calls[e["callId"]]
                if MEMORY_TOOLS.search(call["tool"]):
                    mem_tool_ms += e["t"] - call["t"]
                    mem_tools.append(call["tool"])
        usage = [e["usage"] for e in ev if e.get("phase") == "step_end" and e.get("usage")]
        hit = exp & present
        verdict = judge.get((sysname, r["id"]), {}).get("verdict")
        # Positive cases: retrieval passes when every expected fact reached the model.
        # Abstention cases: related neighbours are always retrievable, so pass = the judge saw no
        # fabricated personal detail; the number of persona facts in context is reported as noise.
        ok_evidence = (hit == exp) if exp else (verdict == "correct")
        rows.append({
            "system": sysname, "id": r["id"], "subtype": c["subtype"], "abstain": not exp,
            "code": r["code"], "ok_evidence": ok_evidence,
            "recall": len(hit) / len(exp) if exp else None,
            "noise": len(present - exp), "forbidden": len(present & forb),
            "boot_ms": (t_turn - r["t0"]) if t_turn else None,
            "pre_model_ms": (first_req - t_turn) if (first_req and t_turn) else None,
            "turn_ms": (t_final - t_turn) if t_turn else None,
            "mem_tool_ms": mem_tool_ms, "mem_tool_calls": len(mem_tools),
            "llm_calls": len(reqs),
            "input_tokens": sum(u.get("inputTokens", 0) + u.get("cacheReadTokens", 0) for u in usage),
            "judge": verdict,
        })

def summarize(rs):
    pos = [r for r in rs if not r["abstain"]]
    neg = [r for r in rs if r["abstain"]]
    lat = lambda k: [r[k] for r in rs if r[k] is not None]
    j = [r["judge"] for r in rs if r["judge"]]
    return {
        "n": len(rs),
        "evidence_pass": sum(r["ok_evidence"] for r in rs),
        "pos_recall": statistics.mean([r["recall"] for r in pos]) if pos else float("nan"),
        "pos_all_found": sum(r["ok_evidence"] for r in pos), "pos_n": len(pos),
        "abstain_clean": sum(r["ok_evidence"] for r in neg), "neg_n": len(neg),
        "noise_avg": statistics.mean([r["noise"] for r in rs]),
        "forbidden_hits": sum(1 for r in rs if r["forbidden"]),
        "judge_correct": sum(1 for v in j if v == "correct"), "judge_partial": sum(1 for v in j if v == "partial"),
        "judge_wrong": sum(1 for v in j if v == "wrong"), "judged": len(j),
        "pos_judge_correct": sum(1 for r in pos if r["judge"] == "correct"),
        "neg_noise_avg": statistics.mean([r["noise"] for r in neg]) if neg else float("nan"),
        "pos_noise_avg": statistics.mean([r["noise"] for r in pos]) if pos else float("nan"),
        "turn_p50": pct(lat("turn_ms"), .5), "turn_p90": pct(lat("turn_ms"), .9),
        "premodel_p50": pct(lat("pre_model_ms"), .5), "premodel_p90": pct(lat("pre_model_ms"), .9),
        "boot_p50": pct(lat("boot_ms"), .5),
        "memtool_calls": sum(r["mem_tool_calls"] for r in rs),
        "memtool_ms_avg": statistics.mean([r["mem_tool_ms"] for r in rs]),
        "llm_calls_avg": statistics.mean([r["llm_calls"] for r in rs]),
        "tokens_avg": statistics.mean([r["input_tokens"] for r in rs]),
        "errors": sum(1 for r in rs if r["code"] != 0),
    }

by_sys = defaultdict(list)
for r in rows:
    by_sys[r["system"]].append(r)
summary = {s: summarize(rs) for s, rs in by_sys.items()}
by_sub = defaultdict(dict)
for s, rs in by_sys.items():
    groups = defaultdict(list)
    for r in rs:
        groups[r["subtype"]].append(r)
    for sub, g in groups.items():
        by_sub[sub][s] = {"pass": sum(r["ok_evidence"] for r in g), "n": len(g),
                          "judge": sum(1 for r in g if r["judge"] == "correct"),
                          "turn_p50": pct([r["turn_ms"] for r in g if r["turn_ms"]], .5)}
out = {"summary": summary, "by_subtype": by_sub, "rows": rows}
(res_dir / "score.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
for s, v in summary.items():
    print(s, {k: (round(x, 3) if isinstance(x, float) else x) for k, x in v.items()})
for sub, v in sorted(by_sub.items()):
    print(f"  {sub:26s}", "  ".join(f"{s}:{x['pass']}/{x['n']}" for s, x in v.items()))

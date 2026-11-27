"""Score the staging/Dreaming scenarios (S1, S2; also Dreaming-only replays from replay-dream.mjs).
Usage: python3 score-scen.py <results_dir> <memory-dataset-scenarios-sN.json>
Reads turns.jsonl, state.jsonl, judge-scen.jsonl; writes scen-score.json and prints a summary."""
import json, re, statistics, sys
from pathlib import Path

res, data = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text())
read = lambda f: [json.loads(l) for l in (res / f).read_text().splitlines() if l.strip()] if (res / f).exists() else []
turns, states, judge = read("turns.jsonl"), read("state.jsonl"), read("judge-scen.jsonl")
MEM = re.compile(r"memory", re.I)
jt = {j["id"]: j for j in judge if j["kind"] == "turn"}
jd = {j["scenario"]: j for j in judge if j["kind"] == "dream"}

def turn_ms(t):
    ev = t["events"]
    t0 = next((e["t"] for e in ev if e.get("phase") == "turn_start"), t["t0"])
    t1 = next((e["t"] for e in ev if e.get("type") == "final"), t["tExit"])
    return (t1 - t0) / 1000

def stderr_nums(t, key):
    return [float(x) for x in re.findall(rf"{key}=([\d.]+)", t["stderr"])]

rows = []
for s in data["scenarios"]:
    st = {x["phase"]: x for x in states if x["scenario"] == s["id"]}
    if "end" not in st:
        continue
    d0, d1, dr = st["start"]["db"], st["after_day1"]["db"], st["dream"]
    ts = [t for t in turns if t["scenario"] == s["id"]]
    tells = [x["query"] for x in s["day1"]]
    staged = [n["text"] for n in d1["staging"]]
    jdream = jd.get(s["id"], {})
    rows.append({
        "id": s["id"], "title": s["title"], "pain": s["pain"],
        # staging: day-1 turns must not touch the long-term store (except explicit feedback)
        "ltm_writes_day1": d1["facts"] - d0["facts"], "embeds_day1": d1["embeddings"] - d0["embeddings"],
        "staged": len(staged), "day1_turns": len(tells),
        "staged_texts": staged,
        "staging_hits_day1": [int(n) for t in ts if t["day"] == "d1" and t.get("expect") for n in stderr_nums(t, "staging")[:1]],
        "staging_ms": [x for t in ts for x in stderr_nums(t, "staging ms")],
        "staging_cleared": len(dr["db"]["staging"]) == 0,
        "dream_status": dr["dream"]["status"], "dream_ms": dr["dream"]["ms"],
        "dream_new": [f["text"] for f in dr["dream"]["newFacts"]],
        "dream_invalidated": [x["id"] for x in dr["dream"]["invalidated"]],
        "gold_add": len(s["dream"]["add"]),
        "add_covered": sum(1 for a in jdream.get("add", []) if a.get("covered")),
        "fact_labels": [f.get("label") for f in jdream.get("facts", [])],
        "consistent": jdream.get("consistent"),
        # a required supersede counts when the seed fact is no longer active after Dreaming (feedback may close it earlier)
        "supersede_need": len(s["dream"]["supersede"]),
        "supersede_hit": sum(1 for fid in s["dream"]["supersede"] if fid not in {f["id"] for f in dr["db"]["activeFacts"]}),
        "wrong_invalidations": jdream.get("wrongInvalidations", []),
        # S2 gold: seed facts a mention / complaint / one-off exception must not close
        "keep_need": len(s["dream"].get("keep", [])),
        "keep_violated": [fid for fid in s["dream"].get("keep", []) if fid not in {f["id"] for f in dr["db"]["activeFacts"]}],
        "rejected": dr["dream"].get("rejected") or [],
        "dream_reason": jdream.get("reason"),
        "turns": [{"id": t["id"], "day": t["day"], "query": t["query"], "verdict": jt.get(t["id"], {}).get("verdict"),
                   "reason": jt.get(t["id"], {}).get("reason"), "ms": round(turn_ms(t), 1),
                   "recall_ms": stderr_nums(t, "recall ms")[:1],
                   "tools": [e["tool"] for e in t["events"] if e.get("type") == "tool_call"],
                   "answer": (t.get("answer") or "")[:300]} for t in ts],
    })

def verdicts(day):
    v = [t["verdict"] for r in rows for t in r["turns"] if t["day"] == day and t["verdict"]]
    return {k: v.count(k) for k in ("correct", "partial", "wrong")} | {"n": len(v)}

all_t = [t for r in rows for t in r["turns"]]
labels = [l for r in rows for l in r["fact_labels"]]
summary = {
    "scenarios": len(rows),
    "day1_answers": verdicts("d1"), "day2_answers": verdicts("d2"),
    "day1_no_ltm_write": sum(1 for r in rows if r["ltm_writes_day1"] == 0 and r["embeds_day1"] == 0),
    "staging_write_ms_max": max((x for r in rows for x in r["staging_ms"]), default=None),
    "staging_cleared": sum(r["staging_cleared"] for r in rows),
    "dream_gold_add": sum(r["gold_add"] for r in rows), "dream_add_covered": sum(r["add_covered"] for r in rows),
    "dream_new_facts": len(labels), "dream_fact_labels": {k: labels.count(k) for k in ("correct", "redundant", "wrong", "junk")},
    "dream_consistent": sum(1 for r in rows if r["consistent"]),
    "supersede_need": sum(r["supersede_need"] for r in rows), "supersede_hit": sum(r["supersede_hit"] for r in rows),
    "wrong_invalidations": sum(len(r["wrong_invalidations"]) for r in rows),
    "keep_need": sum(r["keep_need"] for r in rows), "keep_violated": sum(len(r["keep_violated"]) for r in rows),
    "guard_rejected": sum(len(r["rejected"]) for r in rows),
    "dream_ms_p50": statistics.median([r["dream_ms"] for r in rows]) if rows else None,
    "dream_ms_max": max((r["dream_ms"] for r in rows), default=None),
    "turn_ms_p50": statistics.median([t["ms"] for t in all_t]) if all_t else None,
    "ext_tool_turns": sum(1 for t in all_t if any(not MEM.search(x) for x in t["tools"])),
    "turns": len(all_t),
}
(res / "scen-score.json").write_text(json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=1))
print(json.dumps(summary, ensure_ascii=False, indent=1))
for r in rows:
    print(f"\n{r['id']} {r['title']}: ltm_day1={r['ltm_writes_day1']} staged={r['staged']}/{r['day1_turns']} dream={r['dream_status']} "
          f"{r['dream_ms']}ms add={r['add_covered']}/{r['gold_add']} labels={r['fact_labels']} consistent={r['consistent']} "
          f"supersede={r['supersede_hit']}/{r['supersede_need']} wrongInv={r['wrong_invalidations']} keepViolated={r['keep_violated']} rejected={r['rejected']}")
    print("   new:", r["dream_new"])
    for t in r["turns"]:
        if t["verdict"]:
            print(f"   {t['id']} {t['verdict']:8s} {t['ms']:6.1f}s tools={t['tools']} | {t['reason']}")

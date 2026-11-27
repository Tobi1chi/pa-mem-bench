"""H3 breakdown: judge score (correct=1, partial=0.5) by subtype, agent rounds (main-model LLM calls per turn),
memory tool calls, latency and tokens. Usage: python3 analyze-h3.py results/h3"""
import json, statistics as st, collections, sys
from pathlib import Path
d = json.loads((Path(sys.argv[1]) / "score.json").read_text()); rows = d["rows"]
S = [s for s in ["pa", "patool", "prime", "mnemon"] if any(r["system"] == s for r in rows)]
sc = {"correct": 1, "partial": .5, "wrong": 0}
subs = sorted({r["subtype"] for r in rows})
print("subtype: score/n  L=llm calls avg  M=memory tool calls avg")
for sub in subs + ["ALL"]:
    line = f"{sub:22s}"
    for s in S:
        g = [r for r in rows if r["system"] == s and (sub == "ALL" or r["subtype"] == sub)]
        line += f" {s}:{sum(sc[r['judge']] for r in g):4.1f}/{len(g)} L{st.mean(r['llm_calls'] for r in g):.2f} M{st.mean(r['mem_tool_calls'] for r in g):.2f}"
    print(line)
print()
for s in S:
    g = [r for r in rows if r["system"] == s]
    c = collections.Counter(r["llm_calls"] for r in g)
    print(s, "llm_calls dist", sorted(c.items()), "| no-memtool turns", sum(r["mem_tool_calls"] == 0 for r in g),
          "| turn_ms mean", int(st.mean(r["turn_ms"] for r in g)), "| input tok mean", int(st.mean(r["input_tokens"] for r in g)),
          "| verdicts", dict(collections.Counter(r["judge"] for r in g)))
print()
for s in S:
    print(s, "not correct:", [(r["id"], r["judge"][0]) for r in rows if r["system"] == s and r["judge"] != "correct"])

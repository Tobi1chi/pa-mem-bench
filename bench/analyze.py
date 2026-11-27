"""Deeper breakdown of a scored run: judge by subtype, latency components, failure listing."""
import json, re, sys, statistics
from collections import defaultdict
from pathlib import Path
R = Path(sys.argv[1]); cases = {c["id"]: c for c in json.load(open(sys.argv[2]))["cases"]}
sc = json.load(open(R / "score.json")); rows = sc["rows"]
judge = {(j["system"], j["id"]): j for j in map(json.loads, open(R / "judge.jsonl"))}
S = ["pa", "prime", "mnemon"]
def pct(xs, q):
    xs = sorted(xs); return xs[min(len(xs)-1, int(round(q*(len(xs)-1))))] if xs else None
print("== judge correct / partial / wrong by subtype")
subs = sorted({r["subtype"] for r in rows})
for sub in subs:
    line = []
    for s in S:
        g = [r for r in rows if r["system"] == s and r["subtype"] == sub]
        v = [r["judge"] for r in g]
        line.append(f"{s}:{v.count('correct')}/{v.count('partial')}/{v.count('wrong')} of {len(g)}")
    print(f"  {sub:26s}", "  ".join(line))
print("== latency components (ms)")
res = {s: {json.loads(l)["id"]: json.loads(l) for l in open(R / f"{s}.jsonl")} for s in S}
for s in S:
    pre = []
    for r in res[s].values():
        m = re.search(r"\[pa-memory\] recall ms=(\d+)", r["stderr"])
        if m: pre.append(int(m.group(1)))
    g = [r for r in rows if r["system"] == s]
    tool_turn = [r["mem_tool_ms"] for r in g]
    calls = [r["mem_tool_calls"] for r in g]
    print(f"  {s:7s} turn p50/p90/mean {pct([r['turn_ms'] for r in g],.5)}/{pct([r['turn_ms'] for r in g],.9)}/{round(statistics.mean(r['turn_ms'] for r in g))}"
          f"  pre-model p50 {pct([r['pre_model_ms'] for r in g if r['pre_model_ms']],.5)}"
          f"  pa-recall p50/p90 {pct(pre,.5)}/{pct(pre,.9)}"
          f"  memtool ms/turn mean {round(statistics.mean(tool_turn))} calls/turn {statistics.mean(calls):.2f} (turns w/ call {sum(1 for c in calls if c)})"
          f"  llm calls {statistics.mean(r['llm_calls'] for r in g):.2f} tok {round(statistics.mean(r['input_tokens'] for r in g))}")
    # turns that hit the 240s cap / >60s
    print(f"          turns >60s: {sum(1 for r in g if r['turn_ms']>60000)}  memtool turn p50 by subtype:",
          {sub: pct([r['turn_ms'] for r in g if r['subtype']==sub],.5) for sub in subs})
print("== non-correct verdicts")
for s in S:
    for r in rows:
        if r["system"] != s or r["judge"] == "correct": continue
        c = cases[r["id"]]
        print(f"  {s:6s} {r['id']} {r['subtype']:22s} {r['judge']:7s} ev={'Y' if r['ok_evidence'] else 'n'} noise={r['noise']} forb={r['forbidden']} | {c['query'][:28]} | {judge[(s,r['id'])]['reason'][:70]}")

"""Why does pa's agent use more non-memory tools? Offline analysis of results/full1."""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

res = Path(sys.argv[1]); cases = {c["id"]: c for c in json.load(open(sys.argv[2]))["cases"]}
MEM = re.compile(r"memory|mnemon|conversation_search", re.I)
SYS = ["pa", "prime", "mnemon"]

def btext(c):
    if isinstance(c, str): return c
    out = []
    for b in c or []:
        if isinstance(b, dict):
            if b.get("type") == "text": out.append(b.get("text", ""))
            elif b.get("type") == "tool_result": out.append(btext(b.get("content")))
    return "\n".join(out)

rows = {s: {} for s in SYS}
for s in SYS:
    for line in open(res / f"{s}.jsonl"):
        r = json.loads(line); rows[s][r["id"]] = r

def tools_of(r):
    return [e for e in r["events"] if e.get("type") == "tool_call"]

# 0. one tool_call event shape
for s in SYS:
    for r in rows[s].values():
        t = tools_of(r)
        if t:
            print("SHAPE", s, {k: str(v)[:150] for k, v in t[0].items()}); break

# 1. external tool usage per system, paired by case
ext = {s: {cid: [e for e in tools_of(r) if not MEM.search(e["tool"])] for cid, r in rows[s].items()} for s in SYS}
print("\n== turns with external tools ==")
for s in SYS:
    n = sum(1 for v in ext[s].values() if v)
    names = Counter(e["tool"] for v in ext[s].values() for e in v)
    print(s, n, dict(names))
both = set(rows["pa"]) & set(rows["prime"])
pa_only = sorted(c for c in both if ext["pa"][c] and not ext["prime"][c])
prime_only = sorted(c for c in both if ext["prime"][c] and not ext["pa"][c])
print("pa-only", len(pa_only), "prime-only", len(prime_only), "both", sum(1 for c in both if ext["pa"][c] and ext["prime"][c]))

# 2. by subtype / abstain
print("\n== external-tool turns by subtype (pa / prime / mnemon) ==")
sub = defaultdict(lambda: [0, 0, 0, 0])
for cid in both:
    c = cases[cid]; k = c["subtype"]
    sub[k][3] += 1
    for i, s in enumerate(SYS):
        if cid in ext[s] and ext[s][cid]: sub[k][i] += 1
for k, v in sorted(sub.items()): print(f"  {k:26s} n={v[3]:3d}  {v[0]:3d} {v[1]:3d} {v[2]:3d}")

# 3. pa injection hit vs external tool use
print("\n== pa: injected? vs external tool use ==")
tab = Counter()
for cid, r in rows["pa"].items():
    m = re.search(r"hits=(\d+)", r["stderr"]); hits = int(m.group(1)) if m else -1
    tab[(hits > 0, bool(ext["pa"][cid]))] += 1
print(dict(tab))

# 4. what each system puts in front of the model on the first request
print("\n== first request: system len, tools, injected text ==")
for s in SYS:
    syslens, toolsets, inj = [], Counter(), []
    for cid in list(rows[s])[:100]:
        p = res / f"proxy-{s}" / f"{cid}.jsonl"
        if not p.exists(): continue
        reqs = [json.loads(x) for x in p.read_text().splitlines()]
        reqs = [q for q in reqs if q.get("messages") and "Generate the session title" not in btext(q["messages"][0].get("content"))]
        if not reqs: continue
        q = reqs[0]
        syslens.append(len(btext(q.get("system"))))
        toolsets[tuple(sorted((t if isinstance(t, str) else t.get("name")) for t in q.get("tools") or []))] += 1
        inj.append(len(q["messages"]))
    print(s, "sys_len_med", sorted(syslens)[len(syslens)//2] if syslens else None, "msgs_in_first_req", Counter(inj).most_common(3))
    for ts, n in toolsets.most_common(2): print("   tools", n, ts)

# dump one first request per system (system tail + messages) for reading
for s in SYS:
    cid = "KC019" if (res / f"proxy-{s}" / "KC019.jsonl").exists() else next(iter(rows[s]))
    p = res / f"proxy-{s}" / f"{cid}.jsonl"
    reqs = [json.loads(x) for x in p.read_text().splitlines()]
    reqs = [q for q in reqs if q.get("messages") and "Generate the session title" not in btext(q["messages"][0].get("content"))]
    q = reqs[0]
    Path(res / f"_firstreq-{s}.txt").write_text(
        "SYSTEM:\n" + btext(q.get("system")) + "\n\nTOOLS:\n" + "\n".join((f"- {t}" if isinstance(t, str) else f"- {t.get('name')}: {t.get('description','')}") for t in q.get("tools") or [])
        + "\n\nMESSAGES:\n" + "\n---\n".join(f"[{m['role']}] " + btext(m.get("content")) for m in q["messages"]))

# 5. pa-only cases: query, thinking right before first external call, first calls
print("\n== pa-only external-tool cases ==")
for cid in pa_only:
    r = rows["pa"][cid]; ev = r["events"]
    first = next(i for i, e in enumerate(ev) if e.get("type") == "tool_call" and not MEM.search(e["tool"]))
    think = next((e.get("text", "") for e in reversed(ev[:first]) if e.get("type") == "thinking"), "")
    m = re.search(r"hits=(\d+)", r["stderr"])
    calls = [f'{e["tool"]}:{json.dumps(e.get("input") or e.get("args") or {}, ensure_ascii=False)[:90]}' for e in tools_of(r)][:5]
    print(f"\n{cid} [{cases[cid]['subtype']}] hits={m.group(1) if m else '?'} n_ext={len(ext['pa'][cid])} prime_mem={sum(1 for e in tools_of(rows['prime'][cid]) if MEM.search(e['tool']))}")
    print("  Q:", cases[cid]["query"][:120])
    print("  THINK:", think.replace("\n", " ")[:420])
    for c in calls: print("   ", c)

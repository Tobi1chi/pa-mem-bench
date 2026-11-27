"""Find tool calls that look outside the case workspace, and count first-ext-tool kinds. Prints no file contents."""
import json, re, sys
from collections import Counter
res = sys.argv[1]
MEM = re.compile(r"memory|mnemon|conversation_search", re.I)
OUT = re.compile(r"pa-bench|\.mnemon|\.dsh|~|\$HOME|/home/|\.\.|\benv\b|printenv|/proc|data/")
KEYISH = re.compile(r"sk-[A-Za-z0-9]{16,}")
for s in ["pa", "prime", "mnemon"]:
    esc, kinds, firstkind = Counter(), Counter(), Counter()
    cases_esc, keyhits = [], 0
    for line in open(f"{res}/{s}.jsonl"):
        r = json.loads(line)
        if KEYISH.search(line): keyhits += 1
        own = f"ws/{s}/{r['id']}"
        calls = [e for e in r["events"] if e.get("type") == "tool_call" and not MEM.search(e["tool"])]
        first = True
        for e in calls:
            inp = json.dumps(e.get("input"), ensure_ascii=False) if not isinstance(e.get("input"), str) else e["input"]
            if e["tool"] == "bash":
                k = "ls/find workspace" if re.search(r"\b(ls|find|tree|pwd)\b", inp) and not OUT.search(inp.replace(own, "")) else ("date" if "date" in inp and len(inp) < 120 else "other bash")
            else:
                k = e["tool"]
            if first: firstkind[k] += 1; first = False
            kinds[k] += 1
            if e["tool"] in ("bash", "read", "glob", "grep") and OUT.search(inp.replace(own, "")):
                esc[e["tool"]] += 1
                cases_esc.append((r["id"], inp[:160]))
    print(f"\n### {s}: first external call kind {dict(firstkind)}")
    print(f"   all kinds {dict(kinds)}")
    print(f"   escaping calls {sum(esc.values())} in {len(set(c for c,_ in cases_esc))} cases; result rows with key-like strings: {keyhits}")
    for cid, inp in cases_esc: print("    ", cid, inp)

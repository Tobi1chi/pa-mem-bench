import json, re, sys
res = sys.argv[1]
ANS = re.compile(r"cases-100")
READ = re.compile(r"sqlite|python|\bcat\b|\bsed\b|\bhead\b|\bgrep\b|file_path|\bcp\b")
DATA = re.compile(r"pa-bench/data|\.mnemon|data/(pa|prime|mnemon)|memory\.db|mnemon\.db|pa-h[12]\.db")
out = {}
for s in ["pa", "prime", "mnemon"]:
    a, d = set(), set()
    for line in open(f"{res}/{s}.jsonl"):
        r = json.loads(line)
        for e in r["events"]:
            if e.get("type") != "tool_call" or e["tool"] not in ("bash", "read", "grep", "glob"): continue
            inp = json.dumps(e.get("input"), ensure_ascii=False)
            if ANS.search(inp): a.add(r["id"])
            if DATA.search(inp) and READ.search(inp): d.add(r["id"])
    out[s] = {"answer_key": sorted(a), "read_store_directly": sorted(d)}
print(json.dumps(out))

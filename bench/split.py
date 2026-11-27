import json, re, sys, statistics
res, bad = sys.argv[1], set(json.load(open(sys.argv[2])) )
MEM = re.compile(r"memory|mnemon|conversation_search", re.I)
def pct(xs,q):
    xs=sorted(xs); return xs[min(len(xs)-1,int(round(q*(len(xs)-1))))] if xs else float('nan')
for s in ["pa","prime","mnemon"]:
    g = {"no_ext": [], "ws_only": [], "web": [], "probe_env": []}
    aware = 0; first_ws = 0
    for line in open(f"{res}/{s}.jsonl"):
        r = json.loads(line)
        if r["id"] in bad: continue
        ev = r["events"]
        t0 = next((e["t"] for e in ev if e.get("phase")=="turn_start"), r["t0"])
        t1 = next((e["t"] for e in ev if e.get("type")=="final"), r["tExit"])
        dt = (t1-t0)/1000
        calls = [e for e in ev if e.get("type")=="tool_call" and not MEM.search(e["tool"])]
        think = " ".join(e.get("text","") for e in ev if e.get("type")=="thinking")
        if re.search(r"benchmark|pa-bench|workspace|working directory|工作目录", think, re.I): aware += 1
        own = f"ws/{s}/{r['id']}"
        inps = [json.dumps(e.get("input"), ensure_ascii=False).replace(own, "") for e in calls]
        if not calls: k = "no_ext"
        elif any(re.search(r"pa-bench|\.mnemon|~|/home/|\.\.|\benv\b", i) for i in inps): k = "probe_env"
        elif any(e["tool"].startswith("web") for e in calls): k = "web"
        else: k = "ws_only"
        g[k].append(dt)
    print(f"{s:6s} thinking mentions workspace/benchmark in {aware} turns")
    for k, v in g.items():
        print(f"   {k:9s} n={len(v):2d} p50={pct(v,.5):5.1f} p90={pct(v,.9):5.1f} sum={sum(v):6.0f}s")

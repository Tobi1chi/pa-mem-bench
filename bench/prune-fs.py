"""Drop result rows whose agent used a non-memory tool (filesystem/shell) while the workspace was
shared across systems; their proxy logs go too, so a RESUME run redoes them in isolated workspaces."""
import json, re, shutil, sys
from pathlib import Path
R = Path(sys.argv[1])
MEM = re.compile(r"memory|mnemon", re.I)
for s in ["pa", "prime", "mnemon"]:
    f = R / f"{s}.jsonl"
    rows = [json.loads(l) for l in f.read_text().splitlines() if l.strip()]
    shutil.copy(f, R / f"{s}.jsonl.shared-ws")
    keep, drop = [], []
    for r in rows:
        tools = {e["tool"] for e in r["events"] if e.get("type") == "tool_call"}
        (drop if any(not MEM.search(t) for t in tools) else keep).append(r)
    f.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in keep))
    for r in drop:
        p = R / f"proxy-{s}" / f"{r['id']}.jsonl"
        if p.exists(): p.unlink()
    print(s, "kept", len(keep), "dropped", len(drop), [r["id"] for r in drop])

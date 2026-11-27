import json, sys
r = json.loads(open(sys.argv[1]).readline())
print(list(r.keys()))
for e in r["events"][:80]:
    print({k: str(v)[:200] for k, v in e.items()})
print("STDERR", r["stderr"][-800:])

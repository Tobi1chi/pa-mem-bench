"""Write per-persona ingest inputs for prime (memory_import records) and mnemon (CLI calls).
Usage: python3 ingest-prep.py cases-100.json outdir"""
import json, sys, shlex
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
data = json.loads(src.read_text())
PRIME_TYPE = {"profile": "user_info", "fact": "user_info", "preference": "user_behavior",
              "constraint": "user_behavior", "schedule": "episodic", "episode": "episodic"}
MNEMON_CAT = {"profile": "fact", "fact": "fact", "preference": "preference",
              "constraint": "preference", "schedule": "context", "episode": "context"}
for persona, facts in data["personas"].items():
    prime = []
    for f in facts:
        closed = bool(f.get("invalidAt"))
        rec = {"content": f["text"], "type": PRIME_TYPE.get(f.get("kind") or "fact", "user_info"),
               "dedupe_key": f["id"], "valid_from": f["validAt"], "created_at": f["validAt"],
               "persistence": "s" if closed else "o"}
        if closed:
            rec["valid_to"] = f["invalidAt"]
            rec["rewritten"] = True
        prime.append(rec)
    (out / f"prime-{persona}.json").write_text(json.dumps(prime, ensure_ascii=False))
    lines = ["set -e"]
    for f in facts:
        ents = ",".join(e.replace(",", " ") for e in f.get("entities", []))
        lines.append("mnemon --store persona remember " + " ".join(shlex.quote(x) for x in [
            f["text"], "--cat", MNEMON_CAT.get(f.get("kind") or "fact", "fact"), "--entities", ents,
            "--source", "user", "--no-diff"]) + " >/dev/null")
    (out / f"mnemon-{persona}.sh").write_text("\n".join(lines) + "\n")
    print(persona, len(facts))

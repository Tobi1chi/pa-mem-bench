#!/usr/bin/env bash
# H4 with the new pa (two shards on separate tags to halve wall time; merged afterwards).
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
bash bench/sbx-services.sh h4a pa 18863 18963 >/dev/null
bash bench/sbx-services.sh h4b pa 18864 18964 >/dev/null
cd bench
A=$(python3 -c "import json;print(\",\".join(c[\"id\"] for c in json.load(open(\"cases-h4.json\"))[\"cases\"][0::2]))")
B=$(python3 -c "import json;print(\",\".join(c[\"id\"] for c in json.load(open(\"cases-h4.json\"))[\"cases\"][1::2]))")
RUN_TAG=h4a CASES=cases-h4.json PA_DB=pa-h4.db node run-h3.mjs pa 18863 18963 --only=$A > ../results/h4a/runner-pa.log 2>&1 &
RUN_TAG=h4b CASES=cases-h4.json PA_DB=pa-h4.db node run-h3.mjs pa 18864 18964 --only=$B > ../results/h4b/runner-pa.log 2>&1 &
wait
pkill -f "bench/proxy.mjs 1886[34]"; pkill -f "bench/bailian-relay.mjs 1896[34]"
cat ../results/h4a/pa.jsonl ../results/h4b/pa.jsonl > ../results/h4/pa.jsonl
mkdir -p ../results/h4/proxy-pa ../results/h4/relay-pa
cp ../results/h4a/proxy-pa/*.jsonl ../results/h4b/proxy-pa/*.jsonl ../results/h4/proxy-pa/
cp ../results/h4a/relay-pa/*.jsonl ../results/h4b/relay-pa/*.jsonl ../results/h4/relay-pa/ 2>/dev/null
date > ../results/ab2.done

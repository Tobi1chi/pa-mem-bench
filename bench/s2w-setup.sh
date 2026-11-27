#!/usr/bin/env bash
# Load the S2 seed persona into prime and mnemon for the write-path comparison (pa: data/pa-s2.db exists).
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -uo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
set -a; . ./.env; set +a
python3 - <<'PY'
import json
d = json.load(open("bench/memory-dataset-scenarios-s2.json"))
json.dump({"personas": {"s2": d["seedFacts"]}, "cases": []}, open("bench/cases-s2w.json", "w"), ensure_ascii=False)
PY
python3 bench/ingest-prep.py bench/cases-s2w.json bench/ingest
D=$PWD/data/mnemon-s2; rm -rf "$D"; mkdir -p "$D/data"
(
  export MNEMON_DATA_DIR=$D MNEMON_EMBED_ENDPOINT=https://dashscope.aliyuncs.com/compatible-mode/v1 \
         MNEMON_EMBED_MODEL=text-embedding-v4 MNEMON_EMBED_PROTOCOL=openai MNEMON_EMBED_API_KEY="$BAILIAN_API_KEY"
  mnemon --store persona store create persona >/dev/null
  bash bench/ingest/mnemon-s2.sh
  for i in 1 2 3 4 5; do
    mnemon --store persona embed --all >/dev/null 2>&1 || true
    cov=$(mnemon --store persona embed --status | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['embedded'],d['total_insights'])")
    echo "mnemon embed try $i: $cov"; set -- $cov; [ "$1" = "$2" ] && break; sleep 3
  done
)
now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '{"version":1,"bodies":[{"id":"persona","name":"个人记忆","description":"用户的长期个人记忆：身份、偏好、习惯、物品、日程与人际关系","active":true,"createdAt":"%s","updatedAt":"%s"}]}\n' "$now" "$now" > "$D/data/.dsh-memory-bodies.json"
rm -rf data/prime-s2; mkdir -p smoke ws/ingest
(cd ws/ingest && PRIME_INGEST=1 PRIME_DATA_DIR=$ROOT/data/prime-s2 PRIME_INGEST_FILE=$ROOT/bench/ingest/prime-s2.json \
   DSH_HOME=$ROOT/homes/prime \
   timeout 400 $ROOT/node_modules/.bin/dsh --profile headless --patch $ROOT/bench/prime-bench.yml \
     --patch $ROOT/bench/prime-ingest.yml "只回复 ok" > ../../smoke/prime-ingest-s2.out 2> ../../smoke/prime-ingest-s2.err) || echo "prime ingest exit $?"
grep -h -E "bench-ingest" smoke/prime-ingest-s2.err | cut -c1-120 | tail -2
# Seeds imported through memory_import carry ext_key (an import idempotency key). Real prime memories come from its own
# extraction and have ext_key=''; with the key set, a later L1 SUPERSEDE copies it and hits the unique index, which leaves
# both the old and the new fact unsearchable. Clear it so the seed looks like prime's own memories.
node -e 'const {DatabaseSync}=require("node:sqlite");const db=new DatabaseSync(process.argv[1]);console.log("prime ext_key cleared:",db.prepare("UPDATE l1_records SET ext_key=\x27\x27 WHERE ext_key<>\x27\x27").run().changes)' "$PWD/data/prime-s2/memory.db"

#!/usr/bin/env bash
# Load H1/H2 persona facts into all three systems (direct write, no LLM extraction).
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -euo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
set -a; . ./.env; set +a
python3 bench/ingest-prep.py bench/cases-100.json bench/ingest
mkdir -p data ws
for p in h1 h2; do
  echo "== pa $p"
  node bench/ingest-pa.ts bench/cases-100.json $p data/pa-$p.db

  echo "== mnemon $p"
  D=$PWD/data/mnemon-$p; rm -rf "$D"; mkdir -p "$D/data"
  (
    export MNEMON_DATA_DIR=$D MNEMON_EMBED_ENDPOINT=https://dashscope.aliyuncs.com/compatible-mode/v1 \
           MNEMON_EMBED_MODEL=text-embedding-v4 MNEMON_EMBED_PROTOCOL=openai MNEMON_EMBED_API_KEY="$BAILIAN_API_KEY"
    mnemon --store persona store create persona >/dev/null
    bash bench/ingest/mnemon-$p.sh
    mnemon --store persona embed --all >/dev/null 2>&1 || true
    mnemon --store persona embed --status | tr -d '\n' | head -c 400; echo
  )
  now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  printf '{"version":1,"bodies":[{"id":"persona","name":"个人记忆","description":"用户的长期个人记忆：身份、偏好、习惯、物品、日程与人际关系","active":true,"createdAt":"%s","updatedAt":"%s"}]}\n' "$now" "$now" > "$D/data/.dsh-memory-bodies.json"

  echo "== prime $p"
  rm -rf data/prime-$p
  (cd ws && PRIME_INGEST=1 PRIME_DATA_DIR=$ROOT/data/prime-$p PRIME_INGEST_FILE=$ROOT/bench/ingest/prime-$p.json \
     DSH_HOME=$ROOT/homes/prime DEEPSEEK_BASE_URL=http://127.0.0.1:18802/anthropic \
     timeout 400 $ROOT/node_modules/.bin/dsh --profile headless --patch $ROOT/bench/prime-bench.yml \
       --patch $ROOT/bench/prime-ingest.yml "只回复 ok" > ../smoke/prime-ingest-$p.out 2> ../smoke/prime-ingest-$p.err) || echo "prime ingest exit $?"
  grep -h "bench-ingest" smoke/prime-ingest-$p.err | cut -c1-300 || true
done

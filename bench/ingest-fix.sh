#!/usr/bin/env bash
# Re-run prime ingest and backfill mnemon embeddings until coverage is complete.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -uo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
set -a; . ./.env; set +a
for p in h1 h2; do
  continue_mnemon=0; echo "== mnemon skip"
  (
    export MNEMON_DATA_DIR=$PWD/data/mnemon-$p MNEMON_EMBED_ENDPOINT=https://dashscope.aliyuncs.com/compatible-mode/v1 \
           MNEMON_EMBED_MODEL=text-embedding-v4 MNEMON_EMBED_PROTOCOL=openai MNEMON_EMBED_API_KEY="$BAILIAN_API_KEY"
    for i in 1 2 3 4 5; do
      mnemon --store persona embed --all 2>&1 | tail -1
      cov=$(mnemon --store persona embed --status | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['embedded'],d['total_insights'])")
      echo "try $i: $cov"; set -- $cov; [ "$1" = "$2" ] && break; sleep 3
    done
  )
  echo "== prime $p"
  rm -rf data/prime-$p
  (cd ws && PRIME_INGEST=1 PRIME_DATA_DIR=$ROOT/data/prime-$p PRIME_INGEST_FILE=$ROOT/bench/ingest/prime-$p.json \
     DSH_HOME=$ROOT/homes/prime DEEPSEEK_BASE_URL=http://127.0.0.1:18802/anthropic \
     timeout 400 $ROOT/node_modules/.bin/dsh --profile headless --patch $ROOT/bench/prime-bench.yml \
       --patch $ROOT/bench/prime-ingest.yml "只回复 ok" > ../smoke/prime-ingest-$p.out 2> ../smoke/prime-ingest-$p.err) || echo "prime ingest exit $?"
  grep -h -E "bench-ingest|UNKNOWN|Error" smoke/prime-ingest-$p.err | cut -c1-400 | head -5
  grep -h -E "向量|embedding|嵌入" data/prime-$p/memory.log | tail -4 | cut -c1-200
done

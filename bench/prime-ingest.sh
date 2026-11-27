#!/usr/bin/env bash
# Prime-only (re)ingest: legacy memory_import via helper plugin, embeddings through emb-split adapter.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -uo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
set -a; . ./.env; set +a
for p in h1 h2; do
  echo "== prime $p"
  rm -rf data/prime-$p
  (cd ws && PRIME_INGEST=1 PRIME_DATA_DIR=$ROOT/data/prime-$p PRIME_INGEST_FILE=$ROOT/bench/ingest/prime-$p.json \
     DSH_HOME=$ROOT/homes/prime DEEPSEEK_BASE_URL=http://127.0.0.1:18802/anthropic \
     timeout 400 $ROOT/node_modules/.bin/dsh --profile headless --patch $ROOT/bench/prime-bench.yml \
       --patch $ROOT/bench/prime-ingest.yml "只回复 ok" > ../smoke/prime-ingest-$p.out 2> ../smoke/prime-ingest-$p.err) || echo "prime ingest exit $?"
  grep -h -E "bench-ingest" smoke/prime-ingest-$p.err | cut -c1-300 | head -5
  grep -h -E "向量|嵌|HTTP" data/prime-$p/memory.log | tail -4 | cut -c1-200
done

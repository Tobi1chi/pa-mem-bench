#!/usr/bin/env bash
# One-time H3 setup on the bench host: sandbox DSH homes for the four arms, then load the H3 persona
# into pa, mnemon and prime (direct writes, no LLM extraction; same embedder for all three).
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -uo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
for h in pa:pa patool:pa prime:prime mnemon:mnemon; do
  arm=${h%%:*}; src=${h##*:}
  rm -rf sbx-homes/$arm; mkdir -p sbx-homes/$arm
  for f in homes/$src/* homes/$src/.[!.]*; do
    [ -e "$f" ] || continue
    case "$(basename "$f")" in sessions|logs|memory) continue;; esac
    cp -a "$f" sbx-homes/$arm/
  done
  mkdir -p sbx-homes/$arm/sessions
  [ "$src" = pa ] && ln -sfn /opt/app/pa-bundle sbx-homes/$arm/profiles/headless/node_modules/pa-memory-bench-bundle
done
set -a; . ./.env; set +a
python3 bench/ingest-prep.py bench/cases-h3.json bench/ingest
echo "== pa";  node bench/ingest-pa.ts bench/cases-h3.json h3 data/pa-h3.db
echo "== mnemon"
D=$PWD/data/mnemon-h3; rm -rf "$D"; mkdir -p "$D/data"
(
  export MNEMON_DATA_DIR=$D MNEMON_EMBED_ENDPOINT=https://dashscope.aliyuncs.com/compatible-mode/v1 \
         MNEMON_EMBED_MODEL=text-embedding-v4 MNEMON_EMBED_PROTOCOL=openai MNEMON_EMBED_API_KEY="$BAILIAN_API_KEY"
  mnemon --store persona store create persona >/dev/null
  bash bench/ingest/mnemon-h3.sh
  for i in 1 2 3 4 5; do
    mnemon --store persona embed --all >/dev/null 2>&1 || true
    cov=$(mnemon --store persona embed --status | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['embedded'],d['total_insights'])")
    echo "mnemon embed try $i: $cov"; set -- $cov; [ "$1" = "$2" ] && break; sleep 3
  done
)
now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '{"version":1,"bodies":[{"id":"persona","name":"个人记忆","description":"用户的长期个人记忆：身份、偏好、习惯、物品、日程与人际关系","active":true,"createdAt":"%s","updatedAt":"%s"}]}\n' "$now" "$now" > "$D/data/.dsh-memory-bodies.json"
echo "== prime"
# restart so the running splitter injects the real key (sandboxed prime only has a dummy)
pkill -f "bench/emb-split.mjs" 2>/dev/null; sleep 0.5
(EMB_PORT=18899 EMB_API_KEY="$BAILIAN_API_KEY" setsid nohup node bench/emb-split.mjs > emb-split.log 2>&1 < /dev/null &)
sleep 1
rm -rf data/prime-h3; mkdir -p smoke ws/ingest
(cd ws/ingest && PRIME_INGEST=1 PRIME_DATA_DIR=$ROOT/data/prime-h3 PRIME_INGEST_FILE=$ROOT/bench/ingest/prime-h3.json \
   DSH_HOME=$ROOT/homes/prime \
   timeout 400 $ROOT/node_modules/.bin/dsh --profile headless --patch $ROOT/bench/prime-bench.yml \
     --patch $ROOT/bench/prime-ingest.yml "只回复 ok" > ../../smoke/prime-ingest-h3.out 2> ../../smoke/prime-ingest-h3.err) || echo "prime ingest exit $?"
grep -h -E "bench-ingest" smoke/prime-ingest-h3.err | cut -c1-300 | head -5
grep -h -E "向量|embedding|嵌入" data/prime-h3/memory.log | tail -3 | cut -c1-200
ls data/prime-h3 | head

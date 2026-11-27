#!/usr/bin/env bash
# Usage: RUN_TAG=x bash run.sh [runner args...]   — 3 proxies + 3 runners in parallel (each sequential).
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -uo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
set -a; . ./.env; set +a
: "${RUN_TAG:?}"
R=results/$RUN_TAG; mkdir -p $R
pkill -f "node .*proxy.mjs" ; sleep 1
pgrep -f emb-split.mjs >/dev/null || (EMB_PORT=18899 nohup node bench/emb-split.mjs > emb-split.log 2>&1 &)
declare -A PORT=([pa]=18801 [prime]=18802 [mnemon]=18803)
for s in pa prime mnemon; do
  PROXY_PORT=${PORT[$s]} PROXY_LOG_DIR=$R/proxy-$s nohup node bench/proxy.mjs > $R/proxy-$s.log 2>&1 &
done
sleep 1
PIDS=()
for s in pa prime mnemon; do
  (cd bench && node runner.mjs $s ${PORT[$s]} "$@" >> ../$R/runner-$s.log 2>&1) &
  PIDS+=($!)
done
wait "${PIDS[@]}"
pkill -f "node .*proxy.mjs"
tail -n 3 $R/runner-*.log

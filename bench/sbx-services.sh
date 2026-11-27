#!/usr/bin/env bash
# Start (or restart) one key-injecting DeepSeek proxy + Bailian relay pair, outside the sandbox.
# Usage: bash bench/sbx-services.sh <tag> <arm> <proxyPort> <relayPort>
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -euo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH
TAG=$1 ARM=$2 PP=$3 RP=$4
for p in $PP $RP; do pkill -f "SBX_PORT=$p" 2>/dev/null || true; done
pkill -f "proxy.mjs $PP\$" 2>/dev/null || true; pkill -f "bailian-relay.mjs $RP\$" 2>/dev/null || true
sleep 0.5
mkdir -p results/$TAG
set -a; . ./.env; set +a
PROXY_PORT=$PP PROXY_LOG_DIR=results/$TAG/proxy-$ARM PROXY_API_KEY="$DEEPSEEK_API_KEY" \
  nohup node bench/proxy.mjs $PP > results/$TAG/proxy-$ARM.log 2>&1 &
RELAY_PORT=$RP RELAY_LOG_DIR=results/$TAG/relay-$ARM BAILIAN_API_KEY="$BAILIAN_API_KEY" \
  nohup node bench/bailian-relay.mjs $RP > results/$TAG/relay-$ARM.log 2>&1 &
sleep 1
curl -s -o /dev/null -w "proxy $PP %{http_code}\n" -X POST -d '{"id":"boot"}' http://127.0.0.1:$PP/_case
curl -s -o /dev/null -w "relay $RP %{http_code}\n" -X POST -d '{"id":"boot"}' http://127.0.0.1:$RP/_case

#!/usr/bin/env bash
# dsh-world MemBench smoke: memoryTurns 200 and 20, one shared DeepSeek proxy (unused by a luna agent, kept as a
# fallback route) and one OpenAI relay per arm, then judge. Usage: bash bench/world-mb-smoke.sh <tag> [--only=..]
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
TAG=${1:?tag}; shift
mkdir -p results/$TAG
declare -A PP=([world200]=18884 [world20]=18885) OP=([world200]=18996 [world20]=18997)
for a in world200 world20; do
  pkill -f "openai-relay.mjs ${OP[$a]}\$" 2>/dev/null
  bash bench/sbx-services.sh $TAG $a ${PP[$a]} 1898${PP[$a]: -1} >/dev/null
  (set -a; . ./.env; set +a; NODE_USE_ENV_PROXY=1 RELAY_LOG_DIR=results/$TAG/openai-$a nohup node bench/openai-relay.mjs ${OP[$a]} > results/$TAG/openai-$a.log 2>&1 &)
done
sleep 1
cd bench
for a in world200 world20; do RUN_TAG=$TAG node run-mb.mjs $a ${PP[$a]} ${OP[$a]} "$@" >> ../results/$TAG/runner-$a.log 2>&1 & done
wait
pkill -f "bench/proxy.mjs 1888[45]"; pkill -f "bench/bailian-relay.mjs 1898[45]"; pkill -f "openai-relay.mjs 1899[67]"
set -a; . ../.env; set +a
node judge-mb.mjs ../results/$TAG world200 world20 > ../results/$TAG/judge.log 2>&1
date > ../results/$TAG.done

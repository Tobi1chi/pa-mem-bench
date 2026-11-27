#!/usr/bin/env bash
# Usage: bash bench/h3-run.sh <tag> [runner args...]   — 4 arms in parallel, each sequential, all sandboxed.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH
TAG=$1; shift
rm -f results/$TAG.done
pgrep -f "bench/emb-split.mjs" >/dev/null || { echo "emb-split not running"; exit 1; }
declare -A PP=([pa]=18821 [patool]=18822 [prime]=18823 [mnemon]=18824)
declare -A RP=([pa]=18921 [patool]=18922 [prime]=18923 [mnemon]=18924)
for a in pa patool prime mnemon; do bash bench/sbx-services.sh $TAG $a ${PP[$a]} ${RP[$a]} > /dev/null; done
cd bench
for a in pa patool prime mnemon; do
  RUN_TAG=$TAG node run-h3.mjs $a ${PP[$a]} ${RP[$a]} "$@" >> ../results/$TAG/runner-$a.log 2>&1 &
done
wait
pkill -f "bench/proxy.mjs 1882[1-4]"; pkill -f "bench/bailian-relay.mjs 1892[1-4]"
date > ../results/$TAG.done

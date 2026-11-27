#!/usr/bin/env bash
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
bash bench/sbx-services.sh w1 prime 18843 18943 >/dev/null
bash bench/sbx-services.sh w1 mnemon 18844 18944 >/dev/null
cd bench
RUN_TAG=w1 node run-write.mjs prime 18843 18943 > ../results/w1-prime.log 2>&1 &
RUN_TAG=w1 node run-write.mjs mnemon 18844 18944 > ../results/w1-mnemon.log 2>&1 &
wait
pkill -f "bench/proxy.mjs 1884[34]"; pkill -f "bailian-relay.mjs 1894[34]"
date > ../results/w1-done.flag

#!/usr/bin/env bash
# dev40 with the new pa (tuning check) + H4 with the frozen old pa (baseline), in parallel, sandboxed.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
bash bench/sbx-services.sh dev40v2 pa 18861 18961 >/dev/null
bash bench/sbx-services.sh h4 paold 18862 18962 >/dev/null
cd bench
RUN_TAG=dev40v2 CASES=cases-dev40.json PA_DB=pa-v3.db PA_MAX_STATIC=60 node run-h3.mjs pa 18861 18961 > ../results/dev40v2/runner-pa.log 2>&1 &
RUN_TAG=h4 CASES=cases-h4.json PA_DB=pa-h4.db node run-h3.mjs paold 18862 18962 > ../results/h4/runner-paold.log 2>&1 &
wait
pkill -f "bench/proxy.mjs 1886[12]"; pkill -f "bench/bailian-relay.mjs 1896[12]"
date > ../results/ab1.done

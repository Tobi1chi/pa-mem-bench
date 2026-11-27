#!/usr/bin/env bash
# Full sandboxed run: dev40 A/B (base vs guide) + S1 staging/Dreaming scenarios, in parallel.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH
rm -f results/sbx-done.flag
mkdir -p results/dev40 results/scen1
bash bench/sbx-services.sh dev40 base 18811 18891
bash bench/sbx-services.sh dev40 guide 18812 18892
bash bench/sbx-services.sh scen1 scen 18813 18893
for a in base guide; do rm -f sbx-data/dev40-$a/*; cp data/pa-v3.db sbx-data/dev40-$a/mem.db; done
cd bench
RUN_TAG=dev40 node run-dev40.mjs base 18811 18891 >> ../results/dev40/runner-base.log 2>&1 &
RUN_TAG=dev40 node run-dev40.mjs guide 18812 18892 >> ../results/dev40/runner-guide.log 2>&1 &
RUN_TAG=scen1 node run-scen.mjs 18813 18893 >> ../results/scen1/runner.log 2>&1 &
wait
pkill -f "bench/proxy.mjs 1881[123]" ; pkill -f "bench/bailian-relay.mjs 1889[123]"
date > ../results/sbx-done.flag

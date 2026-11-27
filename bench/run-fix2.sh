#!/usr/bin/env bash
# After run-fix.sh: redo the S1 and S2 Dreaming replays that hit the keep-alive race, then judge them.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH
for i in $(seq 1 360); do [ -f results/fix-done.flag ] && break; sleep 10; done
rm -f results/fix2-done.flag
bash bench/sbx-services.sh fix1 replay 18814 18894
cd bench
run() { RUN_TAG=$1 SCEN_SET=$2 SRC_TAG=$3 PA_MEM_DIR=$4 node replay-dream.mjs 18894 >> ../results/fix1/replay2.log 2>&1; }
NEW=../pa-bundle/pa-memory OLD=../pa-memory-prefix
for t in new1 new2; do run fix1-s1-$t s1 scen1 $NEW; done
run fix1-s1-old1 s1 scen1 $OLD
for t in old1 old2; do run fix1-s2-$t s2 fix1-s2 $OLD; done
run fix1-s2-new2 s2 fix1-s2 $NEW
pkill -f "bench/bailian-relay.mjs 18894"; pkill -f "bench/proxy.mjs 18814"
(set -a; . ../.env; set +a
 for t in fix1-s1-new1 fix1-s1-new2 fix1-s1-old1; do node judge-scen.mjs ../results/$t memory-dataset-scenarios-s1.json; done
 for t in fix1-s2-old1 fix1-s2-old2 fix1-s2-new2; do node judge-scen.mjs ../results/$t memory-dataset-scenarios-s2.json; done) >> ../results/fix1/judge2.log 2>&1
date > ../results/fix2-done.flag

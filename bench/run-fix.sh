#!/usr/bin/env bash
# Validate the staging/Dreaming fixes: S2 live run (new code, sandboxed) + Dreaming-only replays
# (S1 day logs with new/old code, S2 day logs with old/new code). Old code lives in $ROOT/pa-memory-prefix.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH
rm -f results/fix-done.flag
(set -a; . ./.env; set +a; node bench/ingest-pa.ts bench/memory-dataset-scenarios-s2.json s2 data/pa-s2.db)
bash bench/sbx-services.sh fix1 scen 18813 18893
bash bench/sbx-services.sh fix1 replay 18814 18894
cd bench
SCEN_SET=s1 SRC_TAG=scen1 RUN_TAG=fix1-s1-new1 node replay-dream.mjs 18894 > ../results/fix1/replay.log 2>&1
SCEN_SET=s1 SRC_TAG=scen1 RUN_TAG=fix1-s1-new2 node replay-dream.mjs 18894 >> ../results/fix1/replay.log 2>&1
SCEN_SET=s1 SRC_TAG=scen1 RUN_TAG=fix1-s1-old1 PA_MEM_DIR=../pa-memory-prefix node replay-dream.mjs 18894 >> ../results/fix1/replay.log 2>&1
SCEN_SET=s2 RUN_TAG=fix1-s2 node run-scen.mjs 18813 18893 > ../results/fix1/s2-runner.log 2>&1
for r in 1 2; do
  SCEN_SET=s2 SRC_TAG=fix1-s2 RUN_TAG=fix1-s2-old$r PA_MEM_DIR=../pa-memory-prefix node replay-dream.mjs 18894 >> ../results/fix1/replay.log 2>&1
done
SCEN_SET=s2 SRC_TAG=fix1-s2 RUN_TAG=fix1-s2-new2 node replay-dream.mjs 18894 >> ../results/fix1/replay.log 2>&1
pkill -f "bench/proxy.mjs 1881[34]" ; pkill -f "bench/bailian-relay.mjs 1889[34]"
(set -a; . ../.env; set +a
 for t in fix1-s1-new1 fix1-s1-new2 fix1-s1-old1; do node judge-scen.mjs ../results/$t memory-dataset-scenarios-s1.json; done
 for t in fix1-s2 fix1-s2-old1 fix1-s2-old2 fix1-s2-new2; do node judge-scen.mjs ../results/$t memory-dataset-scenarios-s2.json; done) >> ../results/fix1/judge.log 2>&1
date > ../results/fix-done.flag

#!/usr/bin/env bash
# One-time setup for sandboxed runs: per-arm DSH homes (profiles only, no old sessions),
# seed DBs for the v3 dev subset and the S1 scenarios.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -euo pipefail
cd "$ROOT"
export PATH=$NODE_DIR/bin:$PATH DSH_TELEMETRY_DISABLED=1
for h in base guide scen; do
  rm -rf sbx-homes/$h; mkdir -p sbx-homes/$h
  for f in homes/pa/* homes/pa/.[!.]*; do
    [ -e "$f" ] || continue
    [ "$(basename "$f")" = sessions ] && continue
    cp -a "$f" sbx-homes/$h/
  done
  ln -sfn /opt/app/pa-bundle sbx-homes/$h/profiles/headless/node_modules/pa-memory-bench-bundle
done
mkdir -p sbx-data/check sbx-data/check-ws sbx-ws
set -a; . ./.env; set +a
node bench/ingest-pa.ts bench/cases-dev40.json v3 data/pa-v3.db
node bench/ingest-pa.ts bench/memory-dataset-scenarios-s1.json s1 data/pa-s1.db
for a in base guide; do mkdir -p sbx-data/dev40-$a; rm -f sbx-data/dev40-$a/*; cp data/pa-v3.db sbx-data/dev40-$a/mem.db; done
ls sbx-homes/scen sbx-homes/scen/profiles/headless/node_modules

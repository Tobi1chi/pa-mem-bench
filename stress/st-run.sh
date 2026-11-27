#!/usr/bin/env bash
# Agent spot-check: 34 stress probes, pa arm, DeepSeek agent, sandboxed; core-only store vs core + 5000 stream facts.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
export LOCAL_EMBED_URL=${LOCAL_EMBED_URL:?set LOCAL_EMBED_URL to an OpenAI-compatible embeddings endpoint} PA_CHAT_MODEL=qwen3.7-flash
(cd stress && node build-db.ts stress-data.json 0 ../data/stress-0.db && node build-db.ts stress-data.json 5000 ../data/stress-5000.db) || exit 1
export PA_EMBED_URL=$LOCAL_EMBED_URL PA_EMBED_MODEL=qwen3-embedding:0.6b-q8_0
export PA_EMBED_INSTRUCT=$'Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: '
bash bench/sbx-services.sh st0 pa 18871 18971 >/dev/null
bash bench/sbx-services.sh st5k pa 18872 18972 >/dev/null
cd bench
RUN_TAG=st0 CASES=cases-stress.json PA_DB=stress-0.db node run-h3.mjs pa 18871 18971 > ../results/st0/runner-pa.log 2>&1 &
RUN_TAG=st5k CASES=cases-stress.json PA_DB=stress-5000.db node run-h3.mjs pa 18872 18972 > ../results/st5k/runner-pa.log 2>&1 &
wait
pkill -f "bench/proxy.mjs 1887[12]"; pkill -f "bench/bailian-relay.mjs 1897[12]"
set -a; . ../.env; set +a
for t in st0 st5k; do SYSTEMS=pa JUDGE_OUT=judge.jsonl node judge.mjs ../results/$t cases-stress.json; done
date > ../results/st.done

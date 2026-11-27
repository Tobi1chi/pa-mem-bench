#!/usr/bin/env bash
# Work-noise interference test (run-noise.mjs): pa / world200 / world20, each at K=0 and K=$K noise chats.
# K=0 arms run teach -> probe straight away; K>0 arms teach, wait for the noise pool (3 projects x 80 tasks, made
# after every teach so the noise sits between teach and probes in time), import it, probe. Then judge.
# Usage: [SCEN=chat-pet,..] bash bench/noise-bench.sh <tag> [K=240]   (pool: ceil(K/3) tasks per project, per tag)
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
TAG=${1:?tag}; K=${2:-240}
mkdir -p results/$TAG
export PA_EMBED_URL=${LOCAL_EMBED_URL:?set LOCAL_EMBED_URL to an OpenAI-compatible embeddings endpoint} PA_EMBED_MODEL=qwen3-embedding:0.6b-q8_0 PA_CHAT_MODEL=qwen3.7-flash
export PA_EMBED_INSTRUCT=$'Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: '
ARMS=(pa-k0 pa-k$K world200-k0 world200-k$K world20-k0 world20-k$K)
# Per arm: DeepSeek proxy 1887i + Bailian relay 1896i (pa's relay; unused by world arms) and, for world arms, the
# OpenAI relay 1897i. The noise generator gets proxy 18870, Bailian relay 18960 (unused), OpenAI relay 18970.
declare -A PP RP BR
i=1; for a in "${ARMS[@]}"; do PP[$a]=1887$i; BR[$a]=1896$i; RP[$a]=1896$i; [[ $a == world* ]] && RP[$a]=1897$i; i=$((i+1)); done
openai_relay() { # port logdir
  pkill -f "openai-relay.mjs $1\$" 2>/dev/null
  (set -a; . ./.env; set +a; NODE_USE_ENV_PROXY=1 RELAY_LOG_DIR=$2 nohup node bench/openai-relay.mjs $1 > $2.log 2>&1 &)
}
for a in "${ARMS[@]}"; do
  bash bench/sbx-services.sh $TAG $a ${PP[$a]} ${BR[$a]} >/dev/null
  [[ $a == world* ]] && openai_relay ${RP[$a]} results/$TAG/openai-$a
done
bash bench/sbx-services.sh $TAG gen 18870 18960 >/dev/null
openai_relay 18970 results/$TAG/openai-gen
sleep 1
cd bench
run() { RUN_TAG=$TAG node run-noise.mjs $1 $2 ${PP[$1]} ${RP[$1]} --gen=$GEN ${SCEN:+--scen=$SCEN} >> ../results/$TAG/runner-$1.log 2>&1; }
GEN=$(printf "$ROOT/sbx-homes/noisegen-$TAG-%s," stockd logscan mdkit)
TEACH=()
for a in "${ARMS[@]}"; do
  if [[ $a == *-k0 ]]; then (run $a teach && run $a probe) & else run $a teach & TEACH+=($!); fi
done
wait "${TEACH[@]}"
GENP=()
for p in stockd logscan mdkit; do node noise-gen.mjs $ROOT/sbx-homes/noisegen-$TAG-$p $p 18870 18970 --n=$(( (K+2)/3 )) >> ../results/$TAG/gen-$p.log 2>&1 & GENP+=($!); done
wait "${GENP[@]}"
for a in "${ARMS[@]}"; do [[ $a == *-k0 ]] || (run $a noise && run $a probe) & done
wait
pkill -f "bench/proxy.mjs 1887"; pkill -f "bench/bailian-relay.mjs 1896"; pkill -f "openai-relay.mjs 1897"
set -a; . ../.env; set +a
node judge-mb.mjs ../results/$TAG "${ARMS[@]}" > ../results/$TAG/judge.log 2>&1
for a in "${ARMS[@]}" gen; do [[ -d ../results/$TAG/openai-$a ]] && echo "$a $(node openai-cost.mjs ../results/$TAG/openai-$a)"; done > ../results/$TAG/cost.log
date > ../results/$TAG.done

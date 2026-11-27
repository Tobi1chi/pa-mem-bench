#!/usr/bin/env bash
# DSH-MemBench port: pa / prime / mnemon in parallel (each sequential, sandboxed), then judge.
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
cd "$ROOT"; export PATH=$NODE_DIR/bin:$PATH
TAG=${1:-mb}; shift
pgrep -f "bench/emb-split.mjs" >/dev/null || { echo "emb-split not running"; exit 1; }
export PA_EMBED_URL=${LOCAL_EMBED_URL:?set LOCAL_EMBED_URL to an OpenAI-compatible embeddings endpoint} PA_EMBED_MODEL=qwen3-embedding:0.6b-q8_0 PA_CHAT_MODEL=qwen3.7-flash
export PA_EMBED_INSTRUCT=$'Instruct: 给定用户的一句话，检索能帮助回答或需要顾及的用户个人记忆\nQuery: '
declare -A PP=([pa]=18881 [prime]=18882 [mnemon]=18883) RP=([pa]=18981 [prime]=18982 [mnemon]=18983)
for a in pa prime mnemon; do bash bench/sbx-services.sh $TAG $a ${PP[$a]} ${RP[$a]} >/dev/null; done
cd bench
for a in pa prime mnemon; do RUN_TAG=$TAG node run-mb.mjs $a ${PP[$a]} ${RP[$a]} "$@" >> ../results/$TAG/runner-$a.log 2>&1 & done
wait
pkill -f "bench/proxy.mjs 1888[1-3]"; pkill -f "bench/bailian-relay.mjs 1898[1-3]"
set -a; . ../.env; set +a
node judge-mb.mjs ../results/$TAG pa prime mnemon > ../results/$TAG/judge.log 2>&1
date > ../results/$TAG.done

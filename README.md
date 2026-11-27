# pa-mem-bench

Datasets and a comparison harness for the long-term memory of a personal agent. The question it asks: when a user mentions facts about their life in ordinary chat, does the agent later bring back the right ones, keep up with changes, and stay quiet when nothing applies?

pa-mem-bench 是个人助理方向记忆模块的开源评测集：中文口语化的个人事实与提问（偏好、日程、人际、设备、项目、健康……），覆盖直接召回、隐性偏好、多意图、多跳、聚合、更新与纠错、当日便签、近似实体陷阱拒答、技术同词负例和注入安全；并附带在沙箱里对比多个 agent 记忆系统的端到端评测框架。

It was built alongside [pa-mem](../pa-mem) and is used to evaluate it, but the datasets and the harness are system-neutral: an arm is a DSH profile plus a memory plugin.

## Contents

| Path | What |
|---|---|
| `datasets/` | Fact-store datasets (seed facts + cases), their generators and the style profile they follow; `dev/` holds dev subsets. |
| `stress/` | Scale and Dreaming stress sets (`stress-data.json`: a core persona plus 5,000 stream facts; `dense-dev*.json`: dense multi-day chat scenarios with probes), plus the tools that build stores and replay Dreaming. |
| `inproc/` | In-process evals of a memory module against `datasets/` (no agent): recall per mode, the hard multi-direction set, the iteration eval. |
| `bench/` | The end-to-end comparison harness: sandbox, key-injecting relays, runners per experiment, judges, scorers, agent case files, the work-noise test, and the MemBench port (`bench/membench/`, third-party MIT). |
| `reports/` | HTML reports, in-process eval outputs (`reports/inproc/`), and per-run score summaries (`reports/runs/<tag>/`: judge rows, scores, costs; raw transcripts are not included). |
| `docs/eval-notes.zh.md` | The research log behind the numbers (in Chinese): what each dataset tests, leak rules, and per-run findings. |
| `scripts/build-pa-bundle.mjs` | Builds `pa-bundle/` (the pa arm's DSH plugin) from a pa-mem checkout. |

## Datasets

All text is Chinese, written in one user's casual voice (`datasets/style-profile.md`). Facts are bi-temporal (`validAt` / `invalidAt`) with provenance and trust.

| File | Size | Tests |
|---|---|---|
| `memory-dataset-v1.json` | 24 facts, 30 cases | first dev set, morning-digest corrections |
| `memory-dataset-v2-100.json` | 70 facts, 100 cases (30 dev / 70 blind) | hard cases in the style of LongMemEval, LoCoMo / PersonaMem, PrecisionMemBench |
| `hard-multi-direction-30.json` | 30 cases on the v2 store | multi-intent queries, deep implicit preferences, tech-term negatives, adversarial over-reach |
| `memory-dataset-v3-600.json` | ~570 facts, 600 cases (60 dev / 540 blind) | the full taxonomy at a scale where the entity directory must split into core + tail: direct, implicit, multi-intent, multi-hop, aggregation, update / correction, negatives, near-entity abstention, same-day staging, security |
| `memory-dataset-holdout-h1..h4.json` | separate personas | hold-outs written after the leak rules (see below) |
| `memory-dataset-scenarios-s1/s2.json` | multi-session scenarios | write path: facts arrive through chat and Dreaming, then probes |
| `dev/memory-dataset-v3-tail40.json` | 40 v3 cases | facts outside a 60-entity directory (tail recall) |
| `stress/*.json` | see above | scale (5k facts) and dense Dreaming dev sets |
| `bench/cases-*.json` | agent-level case files | the same items as agent prompts, judged end to end (`make-cases.py`, `make-dev40.py`) |
| `bench/noise-tasks.json` | 3 × 80 coding tasks | ordinary work chats for the work-noise interference test |

A dataset file holds `seedFacts` (`id, text, validAt, invalidAt, provenance, entities, tags`) and `cases` (`id, split, category, query, expectedFactIds, mustNotRecall, notes`, plus category-specific fields such as `userReply` / `digest` / `expectedCorrections` for corrections). The generators are deterministic: `node datasets/generate-dataset-v3.ts` and `python3 datasets/generate-*.py` rebuild the files.

**Leak rules.** A memory module's prompts, regexes and keyword lists must not contain entities or phrases from these datasets. pa-mem enforces this with a test that reads `datasets/`. **Hold-out status ends with publication:** H1–H4, S2, H3/H4 agent cases and MemBench were hold-outs for pa-mem's development and are now public. Treat them as validation sets, and generate fresh personas for new blind tests.

## In-process evals

```bash
node scripts/build-pa-bundle.mjs ../pa-mem        # pa-bundle/ (pa-mem core + providers + DSH plugin)
BAILIAN_API_KEY=... node inproc/run-eval.ts --dataset=datasets/memory-dataset-v3-600.json \
  --modes=lexical,hybrid_rerank,planned_hybrid_rerank --concurrency=4 --out=reports/inproc/last-eval-v3-600-report.json
BAILIAN_API_KEY=... node inproc/run-hard-pk.ts
```

Embeddings are cached in `.embed-cache.json` (gitignored). To evaluate another module, replace the imports from `pa-bundle/pa-memory/` with your own adapter exposing the same calls.

## End-to-end comparison harness

Each arm is a DSH headless agent run under bubblewrap (`bench/sandbox.mjs`). The agent sees only Node, the DSH install, its own memory store and an empty workspace. API keys inside are dummies; local relays (`proxy.mjs` for DeepSeek, `bailian-relay.mjs`, `openai-relay.mjs`) add the real keys from `.env` and log every request. Every turn is a fresh chat, so memory carries over only through the memory system under test.

Arms used so far: **pa** (pa-mem via `pa-bundle/`), **prime** and **mnemon** (other DSH memory plugins), and **world** (dsh-world 0.8.5: wiki pages plus a recent-turn window, `world-setup.sh`; place `dsh-world-0.8.5.tgz` in `bench/`, it is not redistributed here).

Requirements: Linux with `bwrap`; Node ≥ 24.9 (`PA_NODE_DIR`, default `~/.local/node`); `npm install` here for DSH; `.env` with `DEEPSEEK_API_KEY`, `BAILIAN_API_KEY`, `OPENAI_API_KEY` (read by the relays and judges only); `LOCAL_EMBED_URL` for runs that use a local embedder. The repo root is the workspace (`PA_BENCH_ROOT` overrides it). Runtime state (`sbx-homes/`, `sbx-data/`, `results/`, …) is gitignored. The per-arm DSH homes under `homes/` were prepared by hand from a DSH install; `bench/sbx-setup.sh` derives the sandbox homes from them.

| Experiment | Entry point | Scoring |
|---|---|---|
| Fact store → agent answers (v3 dev, H3, H4, stress) | `bench/run-h3.mjs`, `bench/run-dev40.mjs`, `bench/run.sh` | `judge.mjs`, `score.py` |
| Write path through chat + Dreaming (S1 / S2) | `bench/run-scen.mjs`, `bench/run-write.mjs` | `judge-scen.mjs`, `score-scen.py`, `score-write.py` |
| MemBench (20 scenarios, 140 probes) | `bench/mb-run.sh` → `run-mb.mjs` | `judge-mb.mjs`, `score-mb.py` |
| Work-noise interference (teach → K work chats → probes) | `bench/noise-bench.sh` | `judge-mb.mjs`, `noise-report.mjs`, `noise-trace.mjs` |

Judges call DeepSeek with a rubric per item; cost logs land next to the results.

## Selected results

From `reports/runs/` (details and caveats in `docs/eval-notes.zh.md`):

- **MemBench, 140 probes** (`runs/mb`): mnemon 120, pa 90 (pa-mem before the Dreaming write-path fixes), prime 17/56 (partial run).
- **Work noise, 3 MemBench scenarios, 26 probes** (`runs/wn`), with K = 0 vs. K = 240 work chats between teaching and probing: pa 22 → 19; dsh-world with a 200-turn window 23 → 13; with a 20-turn window 19 → 17.

## License

MIT, except `bench/membench/scenarios/` (MIT, © drscrewdriver; see `bench/membench/LICENSE`).

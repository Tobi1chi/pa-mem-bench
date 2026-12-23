<div align="center">

<img src="https://raw.githubusercontent.com/Tobi1chi/DSH-OpenPA/main/brand/A-%E9%9D%9B%E8%93%9D%E5%BA%95%E5%A5%B6%E7%99%BD%E7%8C%AB.png" width="56" alt="DSH-OpenPA" />

# pa-mem-bench

**Chinese conversational personal-agent memory datasets and sandboxed comparison harness for recall, state updates, and abstention.**

[简体中文](README.md) · **English**

[![Ecosystem](https://img.shields.io/badge/Ecosystem-DSH--OpenPA-4150D6?style=flat-square)](https://github.com/Tobi1chi/DSH-OpenPA)
![Node](https://img.shields.io/badge/Node-%3E%3D24.9-339933?style=flat-square)
![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-5B6EE1?style=flat-square)
![Status](https://img.shields.io/badge/Status-Benchmark-6E56CF?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[Overview](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/README.en.md) · [App Assembly](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-app.md) · [Module Docs](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-mem-bench.md)

</div>

---

## Overview

`pa-mem-bench` provides datasets and a comparison harness for personal-agent long-term memory. It evaluates whether an agent retrieves the right facts mentioned in passing, tracks updates over time, and abstains when no relevant memory exists.

- **Language & domain**: All text is casual Chinese covering personal preferences, schedules, relationships, devices, projects, and health.
- **Task categories**:
  - Direct recall, implicit preferences
  - Multi-intent, multi-hop, aggregation
  - Updates & corrections, same-day staging notes
  - Near-entity abstention traps, shared-name tech-term negatives
  - Injection safety
- **System-neutral**: Built alongside [pa-mem](https://github.com/Tobi1chi/pa-mem), but both datasets and harness are independent of any specific implementation—each arm is simply a DSH profile plus a memory plugin.

## Repository Layout

| Path | Contents |
|---|---|
| `datasets/` | Fact-store datasets (seed facts + cases), generators, and style profile ([`datasets/style-profile.md`](datasets/style-profile.md)); `dev/` holds dev subsets |
| `stress/` | Scale and Dreaming stress sets (`stress-data.json`: one core persona + 5,000 stream facts; `dense-dev*.json`: dense multi-day chat scenarios with probes), plus store-building and Dreaming-replay tools |
| `inproc/` | In-process evals of a memory module against `datasets/` without an agent: per-mode recall, hard multi-direction set, iteration eval |
| `bench/` | End-to-end comparison harness: sandbox, key-injecting relays, per-experiment runners, judges, scorers, agent case files, work-noise test, and MemBench port (`bench/membench/`, third-party MIT) |
| `reports/` | HTML reports, in-process outputs (`reports/inproc/`), and per-run score summaries (`reports/runs/<tag>/`: judge rows, scores, costs; raw transcripts omitted) |
| [`docs/eval-notes.zh.md`](docs/eval-notes.zh.md) | Research log behind the numbers (in Chinese): what each dataset tests, leak rules, and per-run findings |
| [`scripts/build-pa-bundle.mjs`](scripts/build-pa-bundle.mjs) | Builds `pa-bundle/` (the `pa` arm's DSH plugin) from a `pa-mem` checkout |

## Datasets

All text is written in one user's casual Chinese voice ([`datasets/style-profile.md`](datasets/style-profile.md)). Facts are bi-temporal (`validAt` / `invalidAt`) with provenance and trust.

| File | Size | Tests |
|---|---|---|
| `memory-dataset-v1.json` | 24 facts, 30 cases | First dev set; morning-digest corrections |
| `memory-dataset-v2-100.json` | 70 facts, 100 cases (30 dev / 70 blind) | Hard cases in the style of LongMemEval, LoCoMo / PersonaMem, PrecisionMemBench |
| `hard-multi-direction-30.json` | 30 cases on the v2 store | Multi-intent queries, deep implicit preferences, tech-term negatives, adversarial over-reach |
| `memory-dataset-v3-600.json` | ~570 facts, 600 cases (60 dev / 540 blind) | Full taxonomy at a scale requiring a core + tail entity directory: direct, implicit, multi-intent, multi-hop, aggregation, update / correction, negatives, near-entity abstention, same-day staging, security |
| `memory-dataset-holdout-h1..h4.json` | Separate personas | Hold-outs written after the leak rules (see below) |
| `memory-dataset-scenarios-s1/s2.json` | Multi-session scenarios | Write path: facts arrive through chat and Dreaming, then probes |
| `dev/memory-dataset-v3-tail40.json` | 40 v3 cases | Facts outside a 60-entity directory (tail recall) |
| `stress/*.json` | See layout above | Scale (5k facts) and dense Dreaming dev sets |
| `bench/cases-*.json` | Agent-level case files | Same items rewritten as agent prompts, judged end to end (`make-cases.py`, `make-dev40.py`) |
| `bench/noise-tasks.json` | 3 × 80 coding tasks | Ordinary work chats for the work-noise interference test |

### Schema & Generation

- `seedFacts` fields: `id, text, validAt, invalidAt, provenance, entities, tags`.
- `cases` common fields: `id, split, category, query, expectedFactIds, mustNotRecall, notes`, plus category-specific fields such as `userReply` / `digest` / `expectedCorrections` for corrections.
- Generators are deterministic and rebuild the files via `node datasets/generate-dataset-v3.ts` and `python3 datasets/generate-*.py`.

### Leak Rules

- A memory module's prompts, regexes, and keyword lists must not contain entities or phrases from these datasets; `pa-mem` enforces this with a test that reads `datasets/`.
- **Hold-out status ends with publication**: H1–H4, S2, H3/H4 agent cases, and MemBench were hold-outs during `pa-mem` development and are now public. Treat them as validation sets, and generate fresh personas for new blind tests.

## In-Process Evals

Evaluate a memory module directly without an agent:

```bash
node scripts/build-pa-bundle.mjs ../pa-mem        # pa-bundle/ (pa-mem core + providers + DSH plugin)
BAILIAN_API_KEY=... node inproc/run-eval.ts --dataset=datasets/memory-dataset-v3-600.json \
  --modes=lexical,hybrid_rerank,planned_hybrid_rerank --concurrency=4 --out=reports/inproc/last-eval-v3-600-report.json
BAILIAN_API_KEY=... node inproc/run-hard-pk.ts
```

Embeddings are cached in `.embed-cache.json` (gitignored). To evaluate another module, replace imports from `pa-bundle/pa-memory/` with your own adapter exposing the same calls.

## End-to-End Comparison Harness

Each arm is a DSH headless agent run inside a bubblewrap sandbox ([`bench/sandbox.mjs`](bench/sandbox.mjs)):

- **Isolation**: The agent sees only Node, the DSH install, its own memory store, and an empty workspace.
- **Key-injecting relays**: API keys inside the sandbox are dummies; local relays inject real keys from `.env` and log every request (`proxy.mjs` for DeepSeek, `bailian-relay.mjs`, `openai-relay.mjs`).
- **Fresh turns**: Every turn starts a new chat, so state carries across turns only through the memory system under test.

### Arms

- **pa**: `pa-mem` via `pa-bundle/`.
- **prime**, **mnemon**: Other DSH memory plugins.
- **world**: `dsh-world` 0.8.5 (wiki pages plus a recent-turn window, `world-setup.sh`); place `dsh-world-0.8.5.tgz` in `bench/`, as it is not redistributed here.

### Requirements

- Linux with `bwrap`.
- Node ≥ 24.9 (`PA_NODE_DIR`, default `~/.local/node`).
- Run `npm install` in this repo for DSH.
- `.env` with `DEEPSEEK_API_KEY`, `BAILIAN_API_KEY`, `OPENAI_API_KEY` (read only by relays and judges).
- `LOCAL_EMBED_URL` for runs using a local embedder.
- Repo root is the workspace (`PA_BENCH_ROOT` overrides it). Runtime state (`sbx-homes/`, `sbx-data/`, `results/`, …) is gitignored. Per-arm DSH homes under `homes/` were prepared by hand from a DSH install; `bench/sbx-setup.sh` derives the sandbox homes from them.

### Experiments & Scoring

| Experiment | Entry point | Scoring |
|---|---|---|
| Fact store → agent answers (v3 dev, H3, H4, stress) | `bench/run-h3.mjs`, `bench/run-dev40.mjs`, `bench/run.sh` | `judge.mjs`, `score.py` |
| Write path through chat + Dreaming (S1 / S2) | `bench/run-scen.mjs`, `bench/run-write.mjs` | `judge-scen.mjs`, `score-scen.py`, `score-write.py` |
| MemBench (20 scenarios, 140 probes) | `bench/mb-run.sh` → `run-mb.mjs` | `judge-mb.mjs`, `score-mb.py` |
| Work-noise interference (teach → K work chats → probes) | `bench/noise-bench.sh` | `judge-mb.mjs`, `noise-report.mjs`, `noise-trace.mjs` |

Judges call DeepSeek with a per-item rubric; cost logs are stored alongside the results.

## Selected Results

From `reports/runs/` (details and caveats in [`docs/eval-notes.zh.md`](docs/eval-notes.zh.md)):

- **MemBench, 140 probes** (`runs/mb`): `mnemon` 120; `pa` 90 (`pa-mem` before the Dreaming write-path fixes); `prime` 17/56 (partial run).
- **Work noise, 3 MemBench scenarios, 26 probes** (`runs/wn`), comparing `K = 0` vs. `K = 240` work chats between teaching and probing:

| Arm | K = 0 | K = 240 |
|---|---|---|
| pa | 22 | 19 |
| dsh-world, 200-turn window | 23 | 13 |
| dsh-world, 20-turn window | 19 | 17 |

## License

[MIT](LICENSE), except `bench/membench/scenarios/` (MIT, © drscrewdriver; see [`bench/membench/LICENSE`](bench/membench/LICENSE)).

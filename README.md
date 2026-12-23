<div align="center">

<img src="https://raw.githubusercontent.com/Tobi1chi/DSH-OpenPA/main/brand/A-%E9%9D%9B%E8%93%9D%E5%BA%95%E5%A5%B6%E7%99%BD%E7%8C%AB.png" width="56" alt="DSH-OpenPA" />

# pa-mem-bench

**中文口语个人助理长期记忆评测数据集与沙箱对比框架：测试按需召回、状态变更追踪与拒答边界。**

**简体中文** · [English](README.en.md)

[![Ecosystem](https://img.shields.io/badge/Ecosystem-DSH--OpenPA-4150D6?style=flat-square)](https://github.com/Tobi1chi/DSH-OpenPA)
![Node](https://img.shields.io/badge/Node-%3E%3D24.9-339933?style=flat-square)
![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-5B6EE1?style=flat-square)
![Status](https://img.shields.io/badge/Status-Benchmark-6E56CF?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[文档总览](https://github.com/Tobi1chi/DSH-OpenPA) · [发行组装](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-app.md) · [模块文档](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-mem-bench.md)

</div>

---

## 概述

`pa-mem-bench` 是面向个人助理长期记忆的数据集与对比评测框架，核心验证三件事：用户在日常聊天里随口提到自己的事之后，agent 能不能把对的那几条找回来、能不能跟上事情的变化、没有相关记忆时能不能不乱说。

- **语言与领域**：数据全部采用中文口语，覆盖偏好、日程、人际、设备、项目、健康等个人事实与提问。
- **题型覆盖**：
  - 直接召回、隐性偏好
  - 多意图、多跳、聚合
  - 更新与纠错、当日便签
  - 近似实体陷阱拒答、技术同名词负例
  - 注入安全
- **系统无关**：本仓库与 [pa-mem](https://github.com/Tobi1chi/pa-mem) 一同开发，但数据集和评测框架不绑定特定实现；每个参评系统就是一个 DSH profile 加一个记忆插件。

## 目录结构

| 路径 | 内容 |
|---|---|
| `datasets/` | 记忆库数据集（种子事实 + 用例）、生成脚本以及文风规范（[`datasets/style-profile.md`](datasets/style-profile.md)）；`dev/` 为开发子集 |
| `stress/` | 规模和 Dreaming 压力集：<br>• `stress-data.json`：1 个核心人设 + 5,000 条流水事实<br>• `dense-dev*.json`：多天密集对话场景与提问<br>以及建库和回放 Dreaming 的工具脚本 |
| `inproc/` | 不经过 agent、直接对记忆模块跑 `datasets/` 的评测：各召回模式、多方向难例集、迭代评测 |
| `bench/` | 端到端对比框架：沙箱、注入密钥的中转、各实验 runner/评判/打分脚本、agent 用例文件、工作噪声测试，以及 MemBench 移植（`bench/membench/`，第三方 MIT） |
| `reports/` | HTML 报告、in-process 评测输出（`reports/inproc/`），以及每次运行的分数汇总（`reports/runs/<tag>/`：逐题评判、分数、花费；不含原始对话记录） |
| [`docs/eval-notes.zh.md`](docs/eval-notes.zh.md) | 评测数据背后的研究记录：各数据集测试目标、防泄漏规则与每次运行的发现 |
| [`scripts/build-pa-bundle.mjs`](scripts/build-pa-bundle.mjs) | 从 `pa-mem` 仓库构建 `pa-bundle/`（`pa` 对比组使用的 DSH 插件） |

## 数据集

全部文本模仿同一用户的随口语气（[`datasets/style-profile.md`](datasets/style-profile.md)）。每条事实带有两个时间（`validAt` / `invalidAt`）、来源和可信度。

| 文件 | 规模 | 测什么 |
|---|---|---|
| `memory-dataset-v1.json` | 24 条事实，30 个用例 | 第一版开发集；晨间摘要纠偏 |
| `memory-dataset-v2-100.json` | 70 条事实，100 个用例（30 dev / 70 blind） | 仿 LongMemEval、LoCoMo / PersonaMem、PrecisionMemBench 的难例 |
| `hard-multi-direction-30.json` | 基于 v2 库的 30 个用例 | 多意图、深层隐性偏好、技术同名词负例、对抗性越界 |
| `memory-dataset-v3-600.json` | 约 570 条事实，600 个用例（60 dev / 540 blind） | 完整题型，规模大到实体目录必须拆成核心 + 长尾（直接召回、隐性偏好、多意图、多跳、聚合、更新/纠错、负例、近似实体拒答、当日便签、安全） |
| `memory-dataset-holdout-h1..h4.json` | 各自独立的人设 | 防泄漏规则确立后编写的留出集（见下文防泄漏规则） |
| `memory-dataset-scenarios-s1/s2.json` | 多会话场景 | 写入链路：事实经由聊天和 Dreaming 入库，然后提问 |
| `dev/memory-dataset-v3-tail40.json` | 40 个 v3 用例 | 期望事实都在 60 实体目录之外（长尾召回） |
| `stress/*.json` | 见目录说明 | 规模（5k 事实）与密集 Dreaming 开发集 |
| `bench/cases-*.json` | agent 级用例 | 同源题目改写为 agent 提问，端到端评判（`make-cases.py`、`make-dev40.py`） |
| `bench/noise-tasks.json` | 3 × 80 个编码任务 | 工作噪声测试用的日常工作对话 |

### 数据结构与生成

- `seedFacts` 字段：`id, text, validAt, invalidAt, provenance, entities, tags`。
- `cases` 通用字段：`id, split, category, query, expectedFactIds, mustNotRecall, notes`；各题型另有专用字段（如纠偏题包含 `userReply` / `digest` / `expectedCorrections`）。
- 生成脚本为确定性生成，可通过以下脚本重建文件：
  - `node datasets/generate-dataset-v3.ts`
  - `python3 datasets/generate-*.py`

### 防泄漏规则

- 记忆模块的提示词、正则和关键词表中，不得出现这些数据集里的实体或原句；`pa-mem` 内置了读取 `datasets/` 的自动化测试来检查这一点。
- **公开即失去留出集身份**：H1–H4、S2、H3/H4 agent 用例和 MemBench 在 `pa-mem` 开发期间属于留出集，公开后仅可作为验证集使用；进行新的盲测时请重新生成人设。

## In-process 评测

直接针对记忆模块跑评测（不经过 agent）：

```bash
node scripts/build-pa-bundle.mjs ../pa-mem        # 生成 pa-bundle/（pa-mem 的 core + providers + DSH 插件）
BAILIAN_API_KEY=... node inproc/run-eval.ts --dataset=datasets/memory-dataset-v3-600.json \
  --modes=lexical,hybrid_rerank,planned_hybrid_rerank --concurrency=4 --out=reports/inproc/last-eval-v3-600-report.json
BAILIAN_API_KEY=... node inproc/run-hard-pk.ts
```

向量结果缓存在 `.embed-cache.json`（已 gitignore）。若要评测其他记忆模块，将从 `pa-bundle/pa-memory/` 的导入替换为提供相同接口的适配层即可。

## 端到端对比框架

每个参评系统都是一个运行在 bubblewrap 沙箱里的 DSH headless agent（[`bench/sandbox.mjs`](bench/sandbox.mjs)）：

- **环境隔离**：agent 只能看到 Node、DSH 安装、自身记忆库和一个空工作区。
- **密钥中转与日志**：沙箱内 API key 为占位值；本机中转从 `.env` 注入真实 key 并记录每次请求（`proxy.mjs` 转 DeepSeek、`bailian-relay.mjs` 转百炼、`openai-relay.mjs` 转 OpenAI）。
- **无窗口作弊**：每轮都是新开的对话，唯一能跨轮带过去的只有被测记忆系统。

### 参评系统

- **pa**：`pa-mem`，经由 `pa-bundle/`。
- **prime**、**mnemon**：另外两个 DSH 记忆插件。
- **world**：`dsh-world` 0.8.5，wiki 页面加最近若干轮窗口（`world-setup.sh`）；需自行将 `dsh-world-0.8.5.tgz` 放入 `bench/`，本仓库不再分发该文件。

### 运行要求

- Linux 环境且已安装 `bwrap`。
- Node ≥ 24.9（由 `PA_NODE_DIR` 指定，默认 `~/.local/node`）。
- 在本仓库执行 `npm install` 安装 DSH。
- `.env` 中配置 `DEEPSEEK_API_KEY`、`BAILIAN_API_KEY`、`OPENAI_API_KEY`（仅中转和评判进程读取）。
- 使用本地向量模型的实验需设置 `LOCAL_EMBED_URL`。
- 仓库根目录默认为工作区（可通过 `PA_BENCH_ROOT` 覆盖）。运行时状态（`sbx-homes/`、`sbx-data/`、`results/` 等）均已 gitignore。`homes/` 下各系统的 DSH home 从一份 DSH 安装手工准备，`bench/sbx-setup.sh` 从它们派生出沙箱用 home。

### 实验入口与打分

| 实验 | 入口 | 打分 |
|---|---|---|
| 预置记忆库 → agent 回答（v3 dev、H3、H4、stress） | `bench/run-h3.mjs`、`bench/run-dev40.mjs`、`bench/run.sh` | `judge.mjs`、`score.py` |
| 经由聊天 + Dreaming 的写入链路（S1 / S2） | `bench/run-scen.mjs`、`bench/run-write.mjs` | `judge-scen.mjs`、`score-scen.py`、`score-write.py` |
| MemBench（20 个场景，140 题） | `bench/mb-run.sh` → `run-mb.mjs` | `judge-mb.mjs`、`score-mb.py` |
| 工作噪声干扰（教学 → K 次工作对话 → 提问） | `bench/noise-bench.sh` | `judge-mb.mjs`、`noise-report.mjs`、`noise-trace.mjs` |

评判脚本调用 DeepSeek 按每题独立评分标准打分，花费日志与结果保存在一起。

## 部分结果

以下摘要来自 `reports/runs/`，完整细节与限定条件见 [`docs/eval-notes.zh.md`](docs/eval-notes.zh.md)：

- **MemBench，140 题**（`runs/mb`）：`mnemon` 120；`pa` 90（Dreaming 写入修复之前的 `pa-mem`）；`prime` 17/56（只跑了一部分）。
- **工作噪声，3 个 MemBench 场景，26 题**（`runs/wn`）：比较教学和提问之间插入 `K = 0` 与 `K = 240` 次工作对话。

| 系统 | K = 0 | K = 240 |
|---|---|---|
| pa | 22 | 19 |
| dsh-world，200 轮窗口 | 23 | 13 |
| dsh-world，20 轮窗口 | 19 | 17 |

## 许可证

[MIT](LICENSE)，`bench/membench/scenarios/` 除外：该部分同为 MIT，版权归 drscrewdriver，见 [`bench/membench/LICENSE`](bench/membench/LICENSE)。

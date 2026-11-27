# pa-mem-bench

**中文** | [English](README.en.md)

这是个人助理长期记忆的评测数据集，附带一套对比评测框架。它要回答的问题是：用户在日常聊天里随口提到自己的事，之后 agent 能不能把对的那几条找回来，能不能跟上事情的变化，没有相关记忆时能不能不乱说。

数据全部是中文口语，内容是个人事实和提问：偏好、日程、人际、设备、项目、健康等。题型覆盖以下几类：
- 直接召回、隐性偏好
- 多意图、多跳、聚合
- 更新与纠错、当日便签
- 近似实体陷阱拒答、技术同名词负例
- 注入安全

这套评测和 [pa-mem](https://github.com/Tobi1chi/pa-mem) 一起开发，也用来评测它。不过数据集和框架本身不绑定任何系统：每个参评系统就是一个 DSH profile 加一个记忆插件。

## 目录

| 路径 | 内容 |
|---|---|
| `datasets/` | 记忆库数据集（种子事实 + 用例）、生成脚本，以及它们遵循的文风规范；`dev/` 是开发子集。 |
| `stress/` | 规模和 Dreaming 压力集：<br>• `stress-data.json`：一个核心人设加 5,000 条流水事实<br>• `dense-dev*.json`：多天密集对话场景，带提问<br>还有建库、回放 Dreaming 的工具。 |
| `inproc/` | 不经过 agent、直接拿记忆模块跑 `datasets/` 的评测：各召回模式、多方向难例集、迭代评测。 |
| `bench/` | 端到端对比框架：<br>• 沙箱、注入密钥的中转<br>• 各实验的 runner、评判、打分<br>• agent 用例文件<br>• 工作噪声测试<br>• MemBench 移植（`bench/membench/`，第三方 MIT） |
| `reports/` | HTML 报告、in-process 评测输出（`reports/inproc/`），以及每次运行的分数汇总（`reports/runs/<tag>/`：逐题评判、分数、花费；不含原始对话记录）。 |
| `docs/eval-notes.zh.md` | 这些数字背后的研究记录：每个数据集测什么、防泄漏规则、每次运行的发现。 |
| `scripts/build-pa-bundle.mjs` | 从 pa-mem 仓库构建 `pa-bundle/`（pa 这一组用的 DSH 插件）。 |

## 数据集

全部文本模仿同一个用户的随口语气（`datasets/style-profile.md`）。每条事实都有两个时间（`validAt` / `invalidAt`），并带来源和可信度。

| 文件 | 规模 | 测什么 |
|---|---|---|
| `memory-dataset-v1.json` | 24 条事实，30 个用例 | 第一版开发集；晨间摘要纠偏 |
| `memory-dataset-v2-100.json` | 70 条事实，100 个用例（30 dev / 70 blind） | 仿 LongMemEval、LoCoMo / PersonaMem、PrecisionMemBench 的难例 |
| `hard-multi-direction-30.json` | 基于 v2 库的 30 个用例 | 多意图、深层隐性偏好、技术同名词负例、对抗性越界 |
| `memory-dataset-v3-600.json` | 约 570 条事实，600 个用例（60 dev / 540 blind） | 完整题型，规模大到实体目录必须拆成核心 + 长尾。题型见下方列表 |
| `memory-dataset-holdout-h1..h4.json` | 各自独立的人设 | 防泄漏规则之后写的留出集（见下文） |
| `memory-dataset-scenarios-s1/s2.json` | 多会话场景 | 写入链路：事实经由聊天和 Dreaming 入库，然后提问 |
| `dev/memory-dataset-v3-tail40.json` | 40 个 v3 用例 | 期望事实都在 60 实体目录之外（长尾召回） |
| `stress/*.json` | 见上 | 规模（5k 事实）和密集 Dreaming 开发集 |
| `bench/cases-*.json` | agent 级用例 | 同样的题目改写成 agent 提问，端到端评判（`make-cases.py`、`make-dev40.py`） |
| `bench/noise-tasks.json` | 3 × 80 个编码任务 | 工作噪声测试用的日常工作对话 |

v3 覆盖的题型：
- 直接召回、隐性偏好
- 多意图、多跳、聚合
- 更新 / 纠错
- 负例、近似实体拒答
- 当日便签、安全

每个数据集文件包含两部分：
- `seedFacts`：字段为 `id, text, validAt, invalidAt, provenance, entities, tags`。
- `cases`：通用字段为 `id, split, category, query, expectedFactIds, mustNotRecall, notes`。各题型另有专用字段，例如纠偏题有 `userReply` / `digest` / `expectedCorrections`。

生成脚本是确定性的：`node datasets/generate-dataset-v3.ts` 和 `python3 datasets/generate-*.py` 可以重新生成这些文件。

**防泄漏规则。**
- 记忆模块的提示词、正则和关键词表里，不能出现这些数据集里的实体或原句。pa-mem 有一个测试会读取 `datasets/` 来检查这一点。
- **公开即失去留出集身份：** H1–H4、S2、H3/H4 agent 用例和 MemBench 在 pa-mem 开发期间都是留出集，公开后只能当验证集用。新的盲测请重新生成人设。

## In-process 评测

```bash
node scripts/build-pa-bundle.mjs ../pa-mem        # 生成 pa-bundle/（pa-mem 的 core + providers + DSH 插件）
BAILIAN_API_KEY=... node inproc/run-eval.ts --dataset=datasets/memory-dataset-v3-600.json \
  --modes=lexical,hybrid_rerank,planned_hybrid_rerank --concurrency=4 --out=reports/inproc/last-eval-v3-600-report.json
BAILIAN_API_KEY=... node inproc/run-hard-pk.ts
```

向量结果缓存在 `.embed-cache.json`（已 gitignore）。要评测别的记忆模块，把从 `pa-bundle/pa-memory/` 的导入换成你自己的适配层，提供同样的调用即可。

## 端到端对比框架

每个参评系统都是一个跑在 bubblewrap 沙箱里的 DSH headless agent（`bench/sandbox.mjs`）：
- agent 能看到的只有 Node、DSH 安装、它自己的记忆库和一个空工作区。
- 沙箱里的 API key 都是占位值。真正的 key 由本机中转从 `.env` 注入，每个请求都会记日志：`proxy.mjs` 转 DeepSeek，`bailian-relay.mjs` 转百炼，`openai-relay.mjs` 转 OpenAI。
- 每轮都是新开的对话，所以能跨轮带过去的只有被测的记忆系统。

目前参评的系统：
- **pa**：pa-mem，经由 `pa-bundle/`。
- **prime**、**mnemon**：另外两个 DSH 记忆插件。
- **world**：dsh-world 0.8.5，wiki 页面加最近若干轮窗口（`world-setup.sh`）。需要自己把 `dsh-world-0.8.5.tgz` 放进 `bench/`，本仓库不再分发它。

运行要求：
- Linux，装有 `bwrap`。
- Node ≥ 24.9（`PA_NODE_DIR`，默认 `~/.local/node`）。
- 在本仓库执行 `npm install` 安装 DSH。
- `.env` 里放 `DEEPSEEK_API_KEY`、`BAILIAN_API_KEY`、`OPENAI_API_KEY`。只有中转和评判会读这些 key。
- 用本地向量模型的实验需要设置 `LOCAL_EMBED_URL`。

仓库根目录就是工作区，可以用 `PA_BENCH_ROOT` 改。运行时状态（`sbx-homes/`、`sbx-data/`、`results/` 等）都已 gitignore。`homes/` 下各系统的 DSH home 是从一份 DSH 安装手工准备的，`bench/sbx-setup.sh` 再从它们派生出沙箱用的 home。

| 实验 | 入口 | 打分 |
|---|---|---|
| 预置记忆库 → agent 回答（v3 dev、H3、H4、stress） | `bench/run-h3.mjs`、`bench/run-dev40.mjs`、`bench/run.sh` | `judge.mjs`、`score.py` |
| 经由聊天 + Dreaming 的写入链路（S1 / S2） | `bench/run-scen.mjs`、`bench/run-write.mjs` | `judge-scen.mjs`、`score-scen.py`、`score-write.py` |
| MemBench（20 个场景，140 题） | `bench/mb-run.sh` → `run-mb.mjs` | `judge-mb.mjs`、`score-mb.py` |
| 工作噪声干扰（教学 → K 次工作对话 → 提问） | `bench/noise-bench.sh` | `judge-mb.mjs`、`noise-report.mjs`、`noise-trace.mjs` |

评判调用 DeepSeek，每道题有自己的评分标准；花费日志和结果放在一起。

## 部分结果

来自 `reports/runs/`，细节和限定条件见 `docs/eval-notes.zh.md`：

- **MemBench，140 题**（`runs/mb`）：mnemon 120；pa 90（Dreaming 写入修复之前的 pa-mem）；prime 17/56（只跑了一部分）。
- **工作噪声，3 个 MemBench 场景，26 题**（`runs/wn`）：比较教学和提问之间插入 K = 0 和 K = 240 次工作对话。

| 系统 | K = 0 | K = 240 |
|---|---|---|
| pa | 22 | 19 |
| dsh-world，200 轮窗口 | 23 | 13 |
| dsh-world，20 轮窗口 | 19 | 17 |

## 许可证

MIT，`bench/membench/scenarios/` 除外：那部分同为 MIT，版权归 drscrewdriver，见 `bench/membench/LICENSE`。

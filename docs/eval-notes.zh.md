# `pa-memory` 评测数据集说明

## 文件
- `style-profile.md`：主人个人文风模拟规范。
- `memory-dataset-v1.json`：首批 30 条开发集（24 条基准事实 + 30 条用例）。
- `memory-dataset-v2-100.json`：扩充版 **100 条**评测集（70 条基准双时态事实：60 有效 + 10 历史闭合；前 30 条 `dev` + 后 70 条 `blind` 盲测集），综合引入 **LongMemEval**、**LoCoMo / PersonaMem** 与 **PrecisionMemBench** 的典型难例。
- `hard-multi-direction-30.json`：30 条多意图、深层隐性、技术同词负例与对抗越界压测集。
- `generate-dataset-v3.ts` & `memory-dataset-v3-600.json`：**600 条高难全面评测集**（约 570 条种子事实：~480 条活跃 + ~90 条历史闭合/归档，覆盖 500+ 实体以真实触发静态核心目录 + 动态长尾提示拆分；前 60 条 `dev` + 后 540 条 `blind`）。
- `run-eval.ts`：多模式评测脚本（支持 `--dataset=`、`--out=`、`--concurrency=`、`--cache=` 及新增当日便签、历史溯源、安全注入校验）。
- `last-eval-report.json` / `last-eval-v3-600-report.json`：最近一次实测完整逐条报告。

## v3 600 条用例分布（覆盖难例与安全边界）

| 类别 | 总计 | 测试重点 |
| :--- | :---: | :--- |
| `recall_direct` | 110 | 口语短句、同姓/多项目消歧、长尾单次实体（验证 Dynamic Tail Hints） |
| `recall_implicit` | 95 | 零字面重合深层隐性偏好避坑 |
| `multi_intent_cross_domain` | 75 | 单句 2–4 个跨领域复合意图（高难度） |
| `multi_hop` & `aggregation` | 65 | 跨会话双跳推理 + 全类别清单/财务/装备聚合（豁免过度剪枝） |
| `update_and_correction` | 65 | 多步取代链 + 历史时间点溯源 + 15 条晨间纠偏（验证保留未改前缀） |
| `negative_no_recall` & `tech_overlap_negative` | 85 | 闲聊/情绪 + 50+ 高密度技术同词概念问答零噪音拒答 |
| `abstention_hard_negative` | 65 | 高相似近邻实体陷阱拒答 |
| `staging_same_day` | 20 | 当日跨会话便签直出（含覆盖旧记忆）+ 同会话去重 |
| `boundary_and_security` | 20 | 防回声 + 480 事实库规模下的两段式真 LLM Dreaming + Prompt Injection (`external` 越权 `supersedes`) + 定界符逃逸防护 |

## 防泄漏规则与留出集（2026-11-26）

**背景**：此前 planner 提示词、Dreaming 提示词、纠偏关键词表里直接写入了 v3 评测集的陷阱实体与原句（如 Switch/建行/威联通NAS/龟背竹、“哈哈行吧，今天先这样”、羽毛球/吃辣），v3 的 “blind” 分数因此不再是盲测。已全部改写为抽象规则，并加了机械校验。

- `test/leak-guard.test.ts`：`npm test` 时检查 `src/`（去掉注释后）不得出现任何数据集实体、任何与评测问句/事实相同的 5 字中文片段、以及曾经泄漏过的陷阱词。失败时请把规则改写成抽象描述，不要往白名单里加具体名字。
- `memory-dataset-holdout-h1.json`（由 `generate-holdout-h1.py` 生成，**冻结**）：新人设（成都 Unity 开发者），54 条事实 / 138 题，与 v1–v3 不共享人名，只共享通用名词。**不得根据它的失败用例改 `src/`**；需要新的留出评估时另建 H2。
- 结果以留出集为准，v3 作为开发集（已被调参看过，分数偏乐观）。

| 数据集 | 版本 | 检索 (planned) | 纠偏 | 合计 |
| :--- | :--- | :---: | :---: | :---: |
| v3-600（开发集） | 泄漏版（旧报告） | 491/545 | 15/15 | 545/600 (90.8%) |
| v3-600（开发集） | 去泄漏版 | 476/545 | 15/15 | 530/600 (88.3%) |
| holdout-h1 | 泄漏版基线 | 124/130 | 8/8 | 132/138 (95.7%) |
| holdout-h1 | 去泄漏版 | 125/130 | 8/8 | 133/138 (96.4%) |
| v3-600（开发集） | + 分方向轮转合并 + 锚点兜底 + 后继召回 | 492/545 | 15/15 | 547/600 (91.2%) |
| holdout-h1 | 同上 | 125/130 | 8/8 | 133/138 (96.4%) |
| holdout-h2 | 修复前基线 | 69/90 | — | 69/90 (76.7%) |
| holdout-h2 | 同上（修复后，仅跑一次） | 74/90 | — | 74/90 (82.2%) |

注：planner 为 LLM，同一配置重复运行约有 ±1–2 题波动（v3 上约 ±5 题）。留出集规模（54 条事实）远小于 v3（573 条），拒答类难度偏低。

### holdout-h2（2026-11-26，冻结）
`memory-dataset-holdout-h2.json`（由 `generate-holdout-h2.py` 生成）：杭州知识产权律师人设，85 条事实（12 组取代链）/ 90 题，每题带 `subtype`；`config.maxStaticEntities=60`，使 12 道 `tail_hint` 题的目标实体全部不在静态目录里，专测“目录外长尾”。H2 在修复前先跑基线、修复只在 v3 上调、修复后 H2 只跑一次；同样不得依据其失败用例修改 `src/`。

| subtype | 修复前 | 修复后 |
| :--- | :---: | :---: |
| state_change（还在用旧X吗） | 8/12 | 11/12 |
| multi_intent | 10/15 | 11/15 |
| constraint_violation | 7/10 | 8/10 |
| tail_hint（目录外长尾） | 6/12 | 6/12 |
| aggregation | 5/7 | 5/7 |
| history | 5/5 | 4/5 |
| abstention | 11/12 | 12/12 |
| direct / tech_negative / chitchat | 17/17 | 17/17 |

本轮修复（`src/memory.ts`）：
- **分方向轮转合并** `mergeLanesRoundRobin`：各方向按名次轮流入选，避免一个高分方向挤掉其它方向的第一名。
- **锚点兜底**：planner 拒答时，若问句含库中具体实体（≥3 字，≤3 条事实引用，边界规则排除“帮我…”受益人、拉丁词前缀、修饰词不一致的近邻实体）且带个人线索，则强制按该实体检索（`plan.override="anchor"`）。
- **后继召回**：问句命中只存在于已失效事实的实体且带状态线索（还在/换了/之前…）时，沿 `invalidated_by` 与共享实体找当前有效后继（`plan.override="superseded"`）。

仍弱：`tail_hint`（目录外长尾，planner 看不到目录外实体时仍会拒答或走偏）没有改善；multi_intent 的剩余失败在 v3 上诊断为单方向内部 relGap/perDirKeep 剪枝（漏的事实排在本方向第 3–10 名），不是跨方向截断。

### 默认模型（2026-11-26）
对话类调用（planner / Dreaming / 纠偏合并）默认 `qwen3.8-flash` 且关闭思考（`DEFAULT_BAILIAN_CHAT_MODEL`）；embedding 与 rerank 仍为 `text-embedding-v4` / `qwen3-rerank`。切换后 v3 纠偏 15/15、便签 20/20、边界与安全 20/20；`run-iteration-eval.ts` 的 Suite A 用 flash 模拟主模型时为 36/59（qwen-plus 时 43/59），该项衡量的是主模型调工具的能力。

### 记忆工具指南 + 真实 agent 评测（2026-11-26）
- `src/plugin.ts` 新增 `PA_MEMORY_GUIDE`（静态系统提示段）：说明个人信息只在长期记忆里、没有 `<pa-memory-recall>` 即已查过无结果、`memory_deep_search` 每轮最多 2 次、查不到就直说。
- `compare/` 下的 DSH agent 评测现在全部跑在 bubblewrap 沙箱里（`sandbox.mjs`）：agent 只看得到 `/work`、自己的记忆库和只读的 DSH/插件代码，API key 为占位值，由本地代理（`proxy.mjs`、`bailian-relay.mjs`）替换成真 key。
- `compare/run-dev40.mjs`：v3 开发集 40 题，`base`（无指南）对 `guide`（有指南）A/B。
- `generate-scenarios-s1.py` → `memory-dataset-scenarios-s1.json`：**新人设（西安嵌入式工程师，36 条事实）10 个多会话场景**，测当日便签（不向量化、跨会话可见）→ 真实两段式 Dreaming 入库 → 次日召回。`compare/run-scen.mjs` 运行，`judge-scen.mjs` / `score-scen.py` 评分。已据其失败改过 `src/`（见下节），现在是调参集。

### 便签与 Dreaming 修复 + 留出场景 S2（2026-11-26）
- 改动：`src/dreaming.ts`（便签 200 字、超长保留首尾、闲聊不进便签；Dreaming 提炼只取用户发言、助理回复截断为上下文、提问不算事实、本地时间；裁决保守作废、MERGE 不丢细节）、`src/dream-guards.ts`（程序兜底：只提问跳过提炼、批内去重、复述不改、作废前检查星期/时间/数字是否丢失、MERGE 内容覆盖率）、`src/memory.ts`（接入兜底，`runDreaming` 新增 `timeZone` 选项和 `rejectedInvalidations` 输出）、`src/plugin.ts`（`memory_feedback` 只用于明确纠正）。单测 `test/dream-guards.test.ts`。
- `generate-scenarios-s2.py` → `memory-dataset-scenarios-s2.json`：**留出集**，新人设（成都 UI 设计师，28 条事实）11 个场景，修复前写好，未据此改代码。新增 `keep` 金标（提到、吐槽、一次性例外不能让旧事实失效）。
- `compare/replay-dream.mjs`：用某次运行保存的白天对话重放 Dreaming（不跑 agent），`PA_MEM_DIR` 可指向修复前代码（远程 `~/pa-bench/pa-memory-prefix`）做新旧对比；`run-scen.mjs` 用 `SCEN_SET=s1|s2` 选场景集。
- 结果（`compare/results/fix1-*`）：新代码在 S1 回放 ×2、S2 真实运行 + 回放共 4 次里误作废 0、keep 失效 0、新写入全部判准确（无重复/错误/闲聊），应入库与必须作废全部达成；旧代码同样对话上误作废 2–4 次/轮。S2 真实运行同日 10/10、次日 8/9。程序兜底 4 次运行中未触发，改善来自提示词规则和“只提问跳过”。未解决：S2 仍有 1 句情绪吐槽进了便签。


### 第二轮横评：H3 偏难读取 + S2 写入链路（2026-11-26）
- **H3 留出集**：`generate-holdout-h3.py` → `memory-dataset-holdout-h3.json`（拷贝为 `compare/cases-h3.json`）。人设是青岛物理老师，70 条事实（其中 6 条已被取代）。40 题，题型为多跳 8、隐含约束 8、时间 6、聚合 6、多约束规划 5、应拒答 5、技术题 2。在任何一方跑之前写好并冻结，**不得拿来调 `src/`**。
- **读取对比**（`compare/run-h3.mjs`，沙箱，每题全新种子库）。四个对比组：pa（自动召回 + 指南）、patool（同一引擎，`PA_AUTO_RECALL=0`，只能用工具）、prime、mnemon。
  - 准确率（正确记 1 分，部分正确记 0.5 分）：pa 34.5、patool 35.5、prime 33.5、mnemon 23.5（满分 40）。前三者在噪声范围内。
  - 记忆轮次（每题）：pa 1.24、patool 2.08、prime 1.05、mnemon 2.16。自动召回让记忆轮次减少约 40%。
  - pa 在 19 道题里已经注入了全部所需事实，但其中 17 道仍调用了 deep search。这是下一步的改进点，需要用新题验证。
  - 分析脚本：`analyze-h3.py`、`rounds.py`、`inject-cov.py`。
- **写入对比**（`compare/run-write.mjs`、`write-state.mjs`；`judge-scen.mjs` 支持 `TURNS_FILE/STATE_FILE/OUT_FILE`；`score-write.py`）。在 S2 上，每个系统都用自己真实的写入方式。
  - 当天作答：pa 10/10、prime 8/10、mnemon 5/10。
  - 次日作答：pa 9/9、prime 8/9、mnemon 3/9。
  - 应记要点入库：pa 9/9、prime 8/9、mnemon 3/9。
  - 新写入条目中的错误、无用或重复：pa 0、prime 5、mnemon 2。
- **对比搭建注意事项**：
  - prime 在 headless 下需要每个第一天会话后加一次保活会话，否则后台抽取会被中断。
  - prime 的种子需要清空 `ext_key`（见 `s2w-setup.sh`），否则取代旧事实时会撞唯一索引。
  - mnemon 写入测试必须开启 `lifecycleEnabled`，否则 USER.md 不会被注入。
  - 沙箱网络尚未隔离，有 agent 探测过本机端口（未读到记忆库内容）。
- 报告：`compare/report-h3-write.html`（https://claude.ai/artifact/24ee4vCivXkV6AzeNvXSVr）。

### 去掉自动召回后的重复检索 + 留出集 H4（2026-11-26）
- **问题**：H3 和 dev40 上都出现同一现象。注入的内容已包含全部所需事实，agent 仍调用 `memory_deep_search`：H3 19 题中有 17 题，dev40 20 题中有 16 题。agent 的思考过程常是“召回够了……但也许还有细节”。
- **改动**（只在 dev40 上调）：
  - `src/plugin.ts` 的 `PA_MEMORY_GUIDE`：召回已覆盖问题时直接回答；只有说得出具体缺了哪项个人信息时才补查。
  - `src/dreaming.ts` 的 `formatRecallBlock` 标题：去掉“可能相关、仅供参考”，改为“按相关度排序，可能夹带无关条目，用不上的忽略即可”。
- **H4 留出集**：`generate-holdout-h4.py` → `memory-dataset-holdout-h4.json`（拷贝为 `compare/cases-h4.json`）。人设是广州临床药师，60 条事实。40 题，题型为直接 12、隐含约束 8、多跳 6、聚合 5、规划 5、拒答 4。在任何改动试跑之前冻结，**不得拿来调 `src/`**。
- **A/B 方法**：`run-h3.mjs` 新增 `paold` 组，它跑冻结的旧代码副本，即 bench 机上的 `pa-bundle-old`（`sandbox.mjs` 的 `bundle` 选项）。`CASES`、`PA_DB`、`PA_MAX_STATIC` 三个环境变量用来切换数据集。
- **H4 结果（旧 → 新）**：
  - 得分 37 → 38。
  - 记忆轮次 0.72 → 0.47。
  - 不调用记忆工具就作答的题 19 → 26。
  - 主模型调用 2.00 → 1.75。
  - 输入 token 中位数 13.4k → 6.5k。
  - dev40：得分 37 → 38.5，记忆轮次 1.07 → 0.90，总调用数不变。
- 分析脚本：`ab-breakdown.py`。各打分脚本改为按 `\n` 切行，因为回答里含 Unicode 行分隔符，`splitlines()` 会切错。

### 长期压力测试（2026-11-26）
- **配置**：
  - 嵌入用本地 Qwen3-Embedding-0.6B（ollama，带查询指令前缀，见 `src/bailian.ts` 的 `queryInstruct` 和 `EmbedderPort.embedQuery`）。
  - 重排用百炼 qwen3-rerank。本地 Qwen3-Reranker-0.6B 的分数分布和 pa 的阈值对不上。
  - 规划器与 Dreaming 用 qwen3.7-flash；agent 与裁判用 deepseek-flash。
  - 本地/云端对比：`stress/local-check.ts`，在 dev40 上跑。
- **数据**：`stress/generate-stress.py`（种子 7）→ `stress/stress-data.json`。
  - 核心人设 65 条（南京建筑师）。
  - 6,000 条干扰记忆。
  - 57 道探针题。
  - 60 天对话，含 11 次改口、4 次一次性例外、13 条新信息。
  - 这是合成的调参用数据，可以用来改 `src/`，改完要回 H1–H4 留出集验证。
- **规模**（`stress/stress-scale.ts`）：库从 65 条到 5,065 条。
  - deep search 全中 48 → 45 → 42 → 41（共 49 题）。丢的主要是隐含约束和聚合题。
  - 自动召回在 35–42 之间波动，没有随库变大而单调下降，波动主要来自规划器。
  - 5,000 条时 deep search p50 0.99 s，自动召回 p50 3.0 s（全量扫描向量）。
- **60 天 Dreaming**（`stress/stress-days.ts`）：60 次全部成功。
  - 写入端：11 次改口全部入库；4 次例外都没删掉原来的习惯；13 条新信息全部入库；闲聊 0 条入库。
  - 作废了 15 条旧事实，其中 3 条是误合并（同模板、不同年份的项目经历）。
  - 2 次正当改口被 `would_lose_detail` 拦下。
  - **读取端问题**：Dreaming 写的事实实体太少（“换了华为 Pura 80”没有“手机”实体），规划器按防编造规则返回 `needMemory:false`。结果 11 次改口里有 4 次、13 条新信息里有 4 条自动召回为空，而 deep search 对这些都排第一。qwen3.8-flash 做规划器时 6 道里能召回 4 道。诊断脚本：`stress/debug-days.ts`。
- **agent 抽查**（34 题，`stress/make-stress-cases.py`、`stress/build-db.ts`、`stress/st-run.sh`）：
  - 纯核心库 31.5 分，加 5,000 条干扰后 30.5 分（扣掉 2 题裁判误判）。
  - 记忆轮次 0.32 → 0.65，耗时中位数 5.8 s → 8.7 s。
  - bench 插件新增环境变量 `PA_EMBED_URL`、`PA_EMBED_MODEL`、`PA_EMBED_INSTRUCT`、`PA_CHAT_MODEL`（`run-h3.mjs`、`dream.ts` 透传）。
- 报告：`stress/report-stress.html`。

### DSH-MemBench 移植对比（2026-11-26）
- **来源**：drscrewdriver/dsh-prime-memory 的 20 个场景（MIT，`compare/membench/`，commit 见 `SOURCE_SHA`）。
- **脚本**：`compare/run-mb.mjs` 跑 agent，`compare/judge-mb.mjs` 判分（原仓库三种判法，裁判 deepseek-flash），`compare/score-mb.py` 汇总，`compare/mb-run.sh` 启动。
- **跑法**：
  - 每条消息是一次独立的无头会话。
  - 每个插件一个库，随 20 个场景累积。
  - pa 每个场景结束跑一次 Dreaming。
- **结果**（修复前代码）：
  - mnemon 120/140（85.7%）。
  - pa 90/140（64.3%），时间线 6/20、换说法 1/5 最弱。
  - prime 无头模式抽取失败，17/56，作废。
- **MemBench 现在是验证集**：不得根据它的题目改 `src/`，调参用 `stress/dense-dev.json`。

### Dreaming 写入端修复（2026-11-26）
- **诊断**：`stress/replay-dense.ts` 只跑 Dreaming，再由 deepseek-flash 判断有效事实能否推出每道题的要点。
  - 旧代码在 MemBench 上只保留 72/120，和 agent 得分接近，失分主要在写入端。
  - 典型丢失有三种：同一天的教学被压成最终状态；整场景压成一条超长事实；已过去的日程写入当晚就被归档。
- **改动**：
  - `src/dreaming.ts` Stage 1：一条一个方面；改口写“原定…后改为…”，旧细节和原因写全；改口只影响被改的那一项；实体带类别词；已发生的事标 episode。
  - `src/dreaming.ts` Stage 2：只有同一方面才 MERGE；不同时间的事件互不取代。
  - `src/dream-guards.ts`：
    - `invalidationVerdict`：年份不重合时判 `different_event`；新事实或用户原话（`sourceMessage`）里有换的信号（`CHANGE_CUE_RE`）时，SUPERSEDE 可以丢掉旧的时间地点。
    - `pastDueToEpisode`：写入时已过期的日程改存为 episode。
- **结果**：

  | 数据 | 旧代码 | 新代码 |
  | :--- | :---: | :---: |
  | `dense-dev.json` 原 8 场景，45 题，2 次 | 31 / 26 | 44 / 41 |
  | `dense-dev.json` 新增 2 场景，12 题，2 次 | — | 12 / 12 |
  | MemBench 重放，120 题（验证） | 72 | 89（中间版本 91） |
  | 60 天压力：误作废 / 改口召回 / 新信息召回 | 3 / 7 of 11 / 9 of 13 | 0 / 9 of 11 / 10 of 13 |

- **未完成**：
  - 修复后没有重跑 MemBench agent 端到端评测。
  - 60 天压力跑的是倒数第二版提示词。
  - 顺序题仍弱（MemBench 1/5）。
  - 一次性例外仍会被并进长期习惯。
- **其他脚本**：`stress/cmp-dense.py`、`stress/cmp-days.py`、`stress/debug-stage1.ts`。
- 报告：`stress/report-stress.html`。

### 原型：主体｜方面键 + 代码记录的说话时间（2026-11-26）
- **改动**（schema v4，旧库自动加列）：
  - `facts` 新增 `subject`、`aspect`、`fact_key`、`said_at`、`source_ids`。
  - Stage 1 额外输出 `subject / aspect / category / src`，并看到已有键名（`known_keys`，只有键名，不含事实内容）。
  - `said_at` 和 `source_ids` 由代码根据 `src` 指向的消息填写；`category` 并入 entities。
  - 召回块和 deep search 显示“说于 <当地时间>”，不再显示写入日期。
  - 同键旧事实一定会进入 Stage 2 的候选，并带上键名。是否取代仍由 Stage 2 按内容判断，再过原有保护规则。
  - Stage 1 增加规则：可能单独变化的内容拆成不同方面。Stage 2 增加两条：名称相近的不同方面用 ADD；取代时把旧事实里没变的内容写全。
- **第一版（按键直接取代）失败**：
  - 键名会漂移（“咖啡偏好”和“咖啡摄入”），导致旧值仍然有效。
  - LLM 写的事实不是一条一个值，“预算”被“落地价”取代，“前端+后端”被“数据库换了”取代，信息丢失。
  - 所以键只用来挑候选，不用来做决定。
- **调参集 `dense-dev.json`**（57 题，2 次），`replay-dense.ts` 新增 `SPLIT=1`：每段对话各占一天，每晚跑一次 Dreaming。

  | | 同一天 | 分天，仅有效事实 | 分天，含被取代版本 |
  | :--- | :---: | :---: | :---: |
  | v1（`pa-bundle-v1`） | 51 / 49 | 45 / 40 | 54 / 53 |
  | 原型第二版 | 55 / 50 | 46 / 46 | 55 / 54 |

- **MemBench 分天重放**（验证集，120 题，1 次）：v1 93 → 原型 100；含被取代版本 108 → 115；顺序题 2 → 4。
- **未做**：
  - 读取端还没用上键（规划器目录仍然按 entities 生成）。
  - 自动召回不带出被取代的旧版本，“原来是什么”类问题需要走历史检索。
  - 60 天压力测试和 agent 端到端评测都没有重跑。
- **其他脚本**：`stress/replay-dense.ts`（SPLIT、含历史的判定）、`stress/cmp-dense.py`（stale-live 统计）。

### 读取端：召回时带出被取代的旧版本；gpt-6-luna；本地 4B 重排（2026-11-26）
- **读取端**：
  - `PaMemory.previousVersions(ids)` 返回每条事实直接取代的旧版本（最多 2 条）。
  - `formatRecallBlock` 和 deep search 工具在该条下面缩进显示“此前（说于…，已被上条取代）：…”。
- **OpenAI**：
  - `createOpenAiChatLlm`，以及 chat 适配器的 `dialect: "openai"`：不发 temperature 和 enable_thinking，`reasoning_effort` 默认 none。
  - 规划器也支持 `dialect: "openai"`。
  - 远端 Node 需要 `NODE_USE_ENV_PROXY=1` 才会走代理访问 OpenAI。
- **`replay-dense.ts` 新增 `RECALL=1`**：
  - Dreaming 之后对每道题跑真实的自动召回（规划器 + 重排，取 5 条），只用注入的召回块判分。
  - 同时判两次：不带旧版本、带旧版本。
- **调参集 `dense-dev.json`**（57 题，2 次）：

  | 配置 | 同一天，写入端 | 分天，写入端（含被取代版本） | 分天，自动召回 | 分天，自动召回 + 旧版本 |
  | :--- | :---: | :---: | :---: | :---: |
  | qwen3.7-flash（Dreaming + 规划器） | 55 / 50 | 51 / 44（55 / 54） | 46 / 36 | 50 / 43 |
  | gpt-6-luna（Dreaming + 规划器，reasoning none） | 57 / 57 | 49 / 56（56 / 56） | 46 / 52 | 54 / 53 |

  - 每个场景耗时中位数：同一天 6.3 s（qwen）对 6.4 s（luna），分天 21 s 对 23 s。
- **本地 qwen3-reranker-4b-q8_0**（llama-server :8012，pa 阈值不变）：
  - dev40 校准：AUC 0.909（云端 0.853），但 gold 进前 3 的比例 0.613（云端 0.677），且一半 gold 分数接近 0。
  - 平均耗时 580 ms/查询（云端 160 ms）。
  - 把指令写进 query 没有帮助。
  - 压力库 565 / 5,065 条时：自动召回 34→38 / 40→39，deep search 45→40 / 41→40；召回块里的干扰条目 0.44→0.12 / 0.81→0.46。
  - 不能直接替换：deep search 变差，要用它需要重新标定阈值。
- **默认模型切换**（2026-11-26）：
  - 新增 `createDefaultChatLlm(keys)` / `createDefaultQueryPlanner(keys)`：给了 `openaiApiKey` 就用 gpt-6-luna（openai 方言，reasoning none），否则退回百炼 qwen。
  - `createOpenAiChatLlm` 的 model 可以省略；`createBailianQueryPlanner({dialect:"openai"})` 的默认模型改为 gpt-6-luna。
  - eval 脚本仍需显式传模型名。

### 换重排模型后的标定：`eval/stress/rerank-calib.ts`（2026-11-26）
- **问题**：recall 里约 15 个阈值都是按 qwen3-rerank 的分数分布调的。换一个排序更好的模型，刻度一变，这些阈值就会失效。
- **src 改动**（`src/rerank-profile.ts`）：
  - 每个模型对应一个 profile：`s' = sigmoid(a·logit(s) + b)`，把原始分数映射到参考模型的刻度上，阈值本身不动。
  - PaMemory 按 `reranker.model` 自动加载 profile。没有 profile 的模型使用原始分数，并标记 `rerankCalibration.status = "uncalibrated"`，宿主应给出警告。
- **流程**（只用合成压力库，不碰任何留出集）：
  1. `record`：对每个规模（565 / 5,065 条）跑一遍真实的 recall 和 deep search。缓存规划器结果（按规模 + 查询）、query 向量和这个重排器的原始分数。规划器缓存在两个重排器之间共享，两边看到的检索方向一致。每个重排器只需记录一次。
  2. `fit`：取两个重排器都打过分的（查询，候选）对，用 gold 作标签，分别做 Platt 拟合 P(gold | logit s)，再复合成 a、b。纯离线计算。第一版没有对目标做平滑，Newton 法发散了（α≈2.7e8），已改为 Platt 平滑目标加回溯步长。
  3. `sweep` / `pick`：在拟合点附近扫 25 个配置（a ×0.5–2；映射到 0.54 的原始分数移动 ±3 logit）。全部从缓存回放，没有新的 API 调用，9 个进程并行约 10 分钟。按 probe 奇偶分成 tune 和 check 两半，只用 tune 选参数。
     - 目标函数 J = 自动召回全中 + deep 全中 + 2×拒答 − 10×召回块里的干扰条目。
- **qwen3-reranker:4b-q8_0 的结果**（拟合 a=0.122、b=0.781，即原始 0.006 ≈ 云端 0.54；sweep 选出 b=0.415）：

  | 配置 | 565 条：召回 / deep / 拒答 / 干扰 | 5,065 条：召回 / deep / 拒答 / 干扰 | J tune / check |
  | :--- | :---: | :---: | :---: |
  | 云端 qwen3-rerank | 35 / 45 / 6 / 0.49 | 41 / 41 / 7 / 0.77 | 81.3 / 81.5 |
  | 4B 原始分数 | 34 / 40 / 6 / 0.12 | 40 / 40 / 7 / 0.51 | 81.1 / 86.3 |
  | 4B + 仅 Platt 拟合 | 34 / 45 / 6 / 0.25 | 41 / 42 / 7 / 0.69 | 84.3 / 85.0 |
  | 4B + 选中的 profile | 34 / 45 / 6 / 0.23 | 41 / 42 / 7 / 0.54 | 85.7 / 86.9 |

  - 映射之后 deep search 从 40 回到 45，召回与云端持平，干扰条目比云端少。主要收益来自 Platt 拟合这一步，sweep 只再加了一点。
  - 选中的点在网格边缘（dx=+3）。
  - 延迟没有变化：4B 约 580 ms/次，云端约 160 ms/次。
  - 尚未用 dense-dev 的 `RECALL=1` 做端到端验证（那一步要调 LLM）。
- **怎么跑**：远端 `eval/stress/rc-run.sh`（record + fit）和 `rc-sweep.sh`（并行 sweep + pick）。产出的 `profile-<slug>.json` 加进 `RERANK_PROFILES`，或者通过 `rerankProfile` 传入。
- **缓存**：`eval/stress/out-rcalib/` 保留了重排分数缓存、拟合结果和 `pick.txt`。base DB 和 query 向量在远端。
- **dense-dev 端到端验证**（`recall-dense.ts`）：
  - 设置：gpt-6-luna 分天 Dreaming 跑 2 次，用 `KEEP_DB` 保存每个场景的库，然后在同一批库上跑三组重排配置。规划器是 gpt-6-luna，结果按场景 + 问题缓存，三组共用。judge 为 deepseek-flash，57 题 × 2 次。
  - 结果（自动召回，带旧版本，两次合计）：

    | 配置 | 带旧版本 | 不带旧版本 | 平均注入条数 |
    | :--- | :---: | :---: | :---: |
    | 云端 qwen3-rerank | 104/114 | 87/114 | 2.50 |
    | 4B 原始分数 | 96/114 | 84/114 | 1.88 |
    | 4B + profile | 102/114 | 86/114 | 2.14 |

  - 标定基本补回了原始分数的损失：场景题 13→15/20，ordering 3→4/6，和云端只差 2 题，在噪声范围内。
  - 写入端：live 49 / 48，含被取代版本 56 / 57；每个场景平均约 7.3 条事实。

## dsh-world arm (MemBench)

dsh-world 0.8.5 counts a session as hers only if, at `turn/start`, it already runs under her agent preset and sits in
her room's workspace. The desktop app records both when it opens a chat and before the first message is sent. The
headless runner does neither, which shows up as `DSH_WORLD_SCOPE_CHANGED`. `compare/world-bench-runner` replaces
`headless-runner`: it creates the Agent in the room, records `agent-preset/selected` and workspace membership, flushes,
then sends the task. Its `--json` output is the same stream as dsh-headless.

- `compare/world-setup.sh <home> <memoryTurns>`: builds the profile (dsh-base + dsh-headless + dsh-world + workspace
  registry + runner; life, channels and update check off). The agent model is **gpt-6-luna** via llm-pi-ai's `openai`
  route at `$OPENAI_BASE_URL`, effort `$AGENT_EFFORT` (default low). pi-ai always sends `reasoning.effort: medium`
  and carries the real level in a `configuration_update` input item.
- `compare/openai-relay.mjs <port>`: injects the real key outside the sandbox and logs usage per case. Start it with
  `NODE_USE_ENV_PROXY=1`. `compare/openai-cost.mjs <logDir>…` turns those logs into USD.
- `compare/world-check.mjs`: two-turn wiring check (state a fact, recall it in a new chat).
- `run-mb.mjs world<N>` (N = memoryTurns); `compare/world-mb-smoke.sh <tag> [--only=…]` runs world200 + world20 and
  then the judge.
- Caveat: the other MemBench arms ran a deepseek-flash agent, so model and memory system are confounded.

### Work-noise interference test (`compare/run-noise.mjs`)

Asks whether ordinary agent work between learning a fact and being asked about it hurts recall. Arms `pa-k<K>`, `world200-k<K>`, `world20-k<K>`: teach the MemBench scenarios (default chat-pet, chat-housing, work-deploy), then K work chats, then the probes. The work chats come from `noise-gen.mjs`: three small coding projects from `noise-tasks.json` (80 tasks each), run for real with gpt-6-luna in dsh-world homes. `noise-import.mjs` copies the sessions into her room for world arms, where she archives them on her next start. For pa it turns them into day-log lines and runs one Dreaming pass per 60 chats. `noise-bench.sh <tag> [K]` runs all six arms (K=0 and K), generates the pool after every teach phase, and judges. `noise-report.mjs results/<tag>` reports score, first-request prompt size and input tokens per probe. MemBench is used only to measure, never to tune `src/`. Needs the remote's outbound proxy for OpenAI.

Results from the first run (`results/wn` on the bench host, 2026-11-28): 3 scenarios, 26 probes, K=239 because one generator task died. Scores went pa 22→19, world200 23→13 and world20 19→17. In world200 the largest prompt per probe grew from 9.1k to 36.9k tokens and input per probe from 14.5k to 91.5k. pa's Dreaming kept 49 facts about the work projects, phrased "我的 stockd 项目…", and invalidated 2 of them. OpenAI cost was about $0.65, of which the noise pool was $0.40. The pool generator runs with `DSH_PERMISSION_MODE=danger-full-access`: inside the bench's bwrap, DSH's own Landlock launcher fails to start any command that writes.

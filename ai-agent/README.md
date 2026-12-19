# Agent 工程手册

面向已有编程经验、希望练习 Agent 设计和架构面试的读者。入门实战（`/start`）用同一笔模拟订单练授权、证据选择、恢复和评测。随后可以沿九站推荐路线学核心章节，或直接查阅 8 个技术专题与 8 门项目课。六个方向共 137 道面试题，支持分组回读、每轮五题的口述练习与薄弱题重练。自评保存在当前浏览器。

[观星案例](https://harness.lvy-u.chatgpt.site/night)让读者自己挑地点、排查询、试着交接一份天气报告。天气、车次、时间和报告都为虚构。地点可以一路带到 Codex 的工具调度课和算法站的星空相册。对照[多代理面试题](https://harness.lvy-u.chatgpt.site/agent-applications/multi-agent#scene)，同样的 4 秒、3 秒和 1 秒为什么有时加成 8 秒，有时只用等 5 秒？

六个面试方向各有一场可以改条件的推演。137 道题都可以练习回答、应对追问和换场景复述。原题自评、当前轮次和场景条件保存在当前浏览器，不需要账号或录音。

前七个技术专题各 9 章，Personal Agent 6 章，从故障现场出发，用推算、从零写出的代码草图和参数实验讲清机制，再链接到项目课程与算法站的对应章节：

- **Agent Harness**：最小循环、停止与预算、消息协议、状态与恢复、错误与重试、权限、插话与中断、可观测性。
- **工具管理**：工具定义的 token 成本、设计原则、参数校验、规模化选择、执行编排、结果回注、MCP 与工具安全。
- **上下文工程**：请求组成、有效长度与预算、前缀缓存、指令分层、按需加载、压缩、上下文隔离与失败模式。
- **记忆管理**：记忆分层、写入时机、存储形态、召回打分、更新冲突、遗忘与整合、程序性记忆、作用域与评测。
- **RAG**：何时检索、切块、向量索引、混合检索与 RRF、重排、查询改写、组装与引用、Agentic RAG、评测排障。
- **Agent 评测**：评测对象、数据集与置信区间、评分器、LLM 评审校准、pass@k 与 pass^k、评测环境、轨迹归因、线上闭环。
- **多 Agent**：拆分决策、编排模式、任务委派、通信与共享、子任务生命周期、并发冲突、聚合验证、失败与成本。
- **Personal Agent** 讲常驻和唤醒、跨应用入口、个人上下文、操作确认与沙箱。

八门项目课分别追踪一种实际的设计选择。

- **Codex** 区分当前回合何时结束、活跃目标何时可以推进下一轮，以及发给工作代理的消息能否唤醒它。
- **Grok Build** 追踪单写者会话 Actor、工具批次的路径依赖、嵌套任务的回报目标和唤醒条件。
- **DeepSeek Harness** 在 `0.3.0-alpha.1` 中跟踪输入的认领与撤回、分步提交和系统提示按来源增量更新。
- **Pi Agent** 通过会话树、工具调用配对、MCP 连接时机与模型切换，区分内核约束和宿主策略。
- **OpenCode** 从会话收件箱跟到流式投影和执行接管，比较工具快照可用、缺失及不兼容时的行为。
- **OpenClaw** 讨论上下文溢出的有限恢复、插话与批次调度、父会话收到结果与外部通道送达的区别。
- **Hermes Agent** 讨论回合租约、显式设备绑定、压缩前后的工具回执和后台复盘。
- **Dify** 沿退票工单追踪节点分派、人工确认、暂停恢复、工作区边界、输出重试和远端 A2A 任务。

技术专题与项目课共 133 章。每门课从一个故障或设计问题开始，项目课链接到固定提交的源码。默认连贯阅读，切换到「分章读」可集中练习当前章。接近实验时才启用交互，关闭 JavaScript 仍能读完整课文。术语释义和延伸阅读维护在 `scripts/reading-notes.ts`。面试题可以整组连读，也可以开启自测，先回忆再看答案。

## 运行

```bash
npm ci
npm run check:sources -- /path/to/opensource-harness   # 可选，逐项核对本地源码引用
npm run dev        # http://127.0.0.1:5173
npm run build      # 类型检查 + 产物构建（dist/）
npm run build:netlify # 静态产物（dist-netlify/）
npm run preview    # 预览 Sites 构建产物
```

## 仓库和发布

共享仓库的根目录是 AI 算法学习站，本课程位于 `ai-agent/`。从根目录执行 `npm --prefix ai-agent ci` 和 `npm --prefix ai-agent run dev` 可启动 Agent 站。算法站继续在根目录执行原有命令。两个站点独立安装依赖、构建并发布。

| 站点 | 构建目录 | 发布产物 | 公网入口 |
|---|---|---|---|
| 算法学习站 | 仓库根目录 | `dist/` | [Netlify](https://misaya-academy.netlify.app) · [Sites](https://ai-algorithm-academy.lvy-u.chatgpt.site) |
| Agent 工程手册 | `ai-agent/` | Netlify 使用 `dist-netlify/`，Sites 使用 `dist/` 中的 Worker | [Netlify](https://misaya-agent-atlas.netlify.app) · [Sites](https://harness.lvy-u.chatgpt.site) |

两个站点默认各自发布到原有的 Sites 项目。仅在明确要求 Netlify 时，才上传指定站点的静态目录。如接入 Git 构建，Agent 项目的 base 设为 `ai-agent`，构建命令和发布目录见 `netlify.toml`。Sites 用各站自己的 `.openai/hosting.json`，更新 Agent Sites 源仓时以 `ai-agent/` 子树作为独立项目根。

## 结构

- `index.html`、`src/route.ts` —— 推荐路线、课程、面试题和故障对照
- `start.html`、`src/start.ts` —— 退票案例和交互推演
- `night.html`、`src/night.ts`、`src/modules/night-model.ts` —— 观星地图、查询排程、报告交接及行程参数
- `src/projects-play/` —— 八门项目课中的 11 处情景推演，包含 Dify 原有认领实验的升级
- `src/modules/interview-scenes.ts`、`src/modules/interview-play.ts` —— 六个方向的面试现场与条件计算
- `src/interview-links.ts`、`src/modules/interview-practice.ts` —— 章节与面试题的双向链接、口述练习
- `harness.html`、`tools.html`、`context.html`、`memory.html`、`rag.html`、`eval.html`、`multi-agent.html`、`personal.html` —— 八个技术专题（前七个各 9 章，Personal Agent 6 章），交互逻辑在 `src/topics/`
- `src/topic-catalog.ts` —— 技术专题的章节 id、名称与分组；导航、学习进度与课程目录都从这里读取
- `src/modules/topic-kit.ts`、`src/styles/topic.css` —— 专题共用的步进机、选择题、参数实验与代码草图样式；写作规范见 [docs/topic-authoring.md](docs/topic-authoring.md)
- `codex.html` —— Codex 课程（8 章，回合继续和并发结果回写）
- `grok.html` —— Grok Build 课程（8 章，路径冲突和回退）
- `deepseek.html` —— DeepSeek Harness 课程（9 章，断点与已保存消息）
- `pi.html` —— Pi Agent 课程（8 章，上下文搜索）
- `opencode.html` —— OpenCode 课程（8 章，重启后如何接回任务）
- `openclaw.html` —— OpenClaw 课程（8 章，回执丢失）
- `hermes.html` —— Hermes Agent 课程（9 章，稳定前缀）
- `dify.html` —— Dify 工作流与 Agent（6 章，恢复认领与对账）
- `src/styles/` —— 设计令牌（tokens）→ 基础（base）→ 版式（layout）→ 装置（machine）
- `src/modules/` —— 各交互教学装置（回合步进机、事件流、沙箱模拟器、上下文计量、平台架构图、两份账实验台、扩展图谱与客户端交换台）

## 教学装置

| 装置 | 章节 | 讲什么 |
|---|---|---|
| 首屏循环图 | Hero | Agent Loop 的常驻直觉 |
| 最小循环 × Codex 分层 | 第一章 | 最小循环的七个故障点分别由哪一层接住 |
| 回合循环步进机 | 第二章 | 一轮对话从提交到完成的九个阶段 |
| 协议事件流 | 第二章 | steer 与 interrupt 的事件顺序 |
| 两份账实验台 | 第三章 | rollout 与活跃历史在写入、压缩、恢复时怎样分开 |
| Transcript × Active Context 实验台 | 第三章 | replacement history 与 checkpoint 替换 |
| 扩展边界图谱 | 第三章 | 授权证据、验证回答与长期记忆各存在哪 |
| 沙箱 × 审批模拟器 | 第四章 | 命令规则、审批策略与系统沙箱三根轴 |
| 工具管线步进器 | 第五章 | 一次工具调用从发现到回注的六个检查点 |
| 平台架构图 | 第六章 | 客户端、App Server、Core 与执行宿主的分工 |
| 客户端表面交换台 | 第六章 | CLI、IDE、App Server、SDK、codex exec 与 GitHub Action |
| 配置覆盖判定器 | 第七章 | 配置覆盖与项目指令拼接 |
| 子代理编排台 | 第七章 | fork_turns、信箱排队与唤醒、权限只收紧 |

Grok Build 课程另含故障点全局图、回合步进机、ACP 取消场景、工具批次结局、扩展边界图谱、副作用路由台、权限 × 沙箱实验台、Session 演化台、上下文压力表、子代理唤醒闸门与运行表面交换台。

DeepSeek Harness 课程另含最小循环 × dsh 结构全局图、组合层定位器、运行表面交换台、Turn / Step 事件步进机、事件 → Surface → Model 投影台、系统提示拼装顺序台、工具调度时间线、执行世界交换台、文件边界 × 审批通道实验台与历史重建 × Compaction 投影台。

Pi Agent 课程另含最小循环 × Pi 分层全局图、事件 × 公开状态实验、一次 run 的事件步进机、双队列调度台、工具批次排序实验、Provider 适配交换台、会话树实验台、上下文压缩投影台、机制选择练习、MCP 工具暴露实验、运行入口交换台、差分帧对比台与责任归属练习。

OpenCode 的实验从一张故障点全局图出发，跟踪插话、排队、压缩怎样在收件箱边界交付，断线后怎样以 SQLite 投影为准，再看工具快照、审批裁决、上下文拼装、子代理派生和重启后的症状定位。

OpenClaw 课程另含常驻助理 × 结构全局图、表面接线板、事件源走查、三层循环步进机、收束裁决机、状态投影台、记忆追踪台、命令审批闸门链、子代理完成投递走查、重试预算模拟器与症状定位器。

Hermes Agent 课程另含全局故障图、回合生命周期步进机、崩溃时刻实验台、Footprint Ladder 判定器、后端交换台、会话与压缩投影台、技能复盘判定、运行表面交换台、cron 交付目标识别与四症状定位器。

## 事实边界

- [2026 年 12 月的源码核对](docs/source-audit-2026-12-11.md)记录八个项目各自的分支、提交、机制与教学边界。
- [2026 年 11 月的源码核对](docs/source-audit-2026-11-21.md)列出了七个提交、关键更新与教学边界。[9 月核对记录](docs/source-audit-2026-09-23.md)作为历史资料保留。
- 网页只呈现学生需要的机制、运行轨迹、取舍与练习；源码文件、行号和证据映射不再混入课程正文。
- 数字默认值、实验特性和迁移中能力只对对应快照与入口成立；页面会明确区分当前实现、实验能力与教学简化。
- 交互装置用于解释状态变化，不模拟官方 API，也不构成性能、安全或产品能力承诺。

## 技术选型

Vite + 原生 TypeScript，零运行时依赖。动效只用 CSS / WAAPI / IntersectionObserver /
SMIL，全部尊重 `prefers-reduced-motion`；JS 失效时页面退化为完整静态文档。

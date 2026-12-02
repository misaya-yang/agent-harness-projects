# Agent 工程手册

面向已有编程经验、希望通过开源实现提升 **Agent 设计能力与架构面试表达** 的学习网站。内容分两条线：七个**技术专题**归纳与具体项目无关的通用做法，七门**项目课程**对照真实源码。首页另按运行循环、状态协议、工具、安全、上下文、记忆、扩展、多代理、客户端和可靠性十个能力模块提供主题入口。

技术专题每个 9 章，从故障现场出发，用推算、从零写出的代码草图和参数实验讲清机制，再链接到项目课程与算法站的对应章节：

- **Agent Harness**：最小循环、停止与预算、消息协议、状态与恢复、错误与重试、权限、插话与中断、可观测性。
- **工具管理**：工具定义的 token 成本、设计原则、参数校验、规模化选择、执行编排、结果回注、MCP 与工具安全。
- **上下文工程**：请求组成、有效长度与预算、前缀缓存、指令分层、按需加载、压缩、上下文隔离与失败模式。
- **记忆管理**：记忆分层、写入时机、存储形态、召回打分、更新冲突、遗忘与整合、程序性记忆、作用域与评测。
- **RAG**：何时检索、切块、向量索引、混合检索与 RRF、重排、查询改写、组装与引用、Agentic RAG、评测排障。
- **Agent 评测**：评测对象、数据集与置信区间、评分器、LLM 评审校准、pass@k 与 pass^k、评测环境、轨迹归因、线上闭环。
- **多 Agent**：拆分决策、编排模式、任务委派、通信与共享、子任务生命周期、并发冲突、聚合验证、失败与成本。

七门项目课程：

- **Codex**：ThreadStore、双向 App Server 请求与权限配置；压缩工作集和持久历史分开。
- **Grok Build**：单写者会话 Actor；工具规则拒绝和用户拒绝影响批次的方式不同。
- **DeepSeek Harness**：实时帧与持久结算分开；POSIX SSH Provider 可组成远程执行环境。该版本是开发者预览。
- **Pi Agent**：JSONL 分支会话、MCP、Tool Search 与 Codemode；Durable、SDK 和 RPC 各有边界。
- **OpenCode**：输入先存入收件箱，由会话协调器推进模型步骤。重连可查已保存的会话状态；补读旧事件需要宿主保留事件正文。
- **OpenClaw**：同一会话的输入通过邮箱协调，后台自动化可以再次唤醒会话。默认使用 SQLite，部分数据类别可选 PostgreSQL。
- **Hermes Agent**：持久租约标识谁拥有活动回合。后台复盘在后续提示重建时提供经验；六个内置执行后端还可通过插件扩展。

十个主题都从一个故障或设计问题开始。读者可以先判断下一步会发生什么，再比较两种实现并运行相应实验。课程通过固定提交的源码链接说明依据。阅读器支持模块直达、前后切换与浏览器返回；JS 失效时仍保留完整静态长文。

## 运行

```bash
npm ci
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

本次采用手动发布，Netlify 只上传目标站点的静态目录。如接入 Git 构建，Agent 项目的 base 设为 `ai-agent`，构建命令和发布目录见 `netlify.toml`。Sites 用各站自己的 `.openai/hosting.json`，更新 Agent Sites 源仓时以 `ai-agent/` 子树作为独立项目根。

## 结构

- `index.html` —— 技术专题、项目课程与十个能力模块的主题学习路径
- `harness.html`、`tools.html`、`context.html`、`memory.html`、`rag.html`、`eval.html`、`multi-agent.html`、`personal.html` —— 八个技术专题（前七个各 9 章，Personal Agent 6 章），交互逻辑在 `src/topics/`
- `src/topic-catalog.ts` —— 技术专题的章节 id、名称与分组；导航、学习进度与课程目录都从这里读取
- `src/modules/topic-kit.ts`、`src/styles/topic.css` —— 专题共用的步进机、选择题、参数实验与代码草图样式；写作规范见 [docs/topic-authoring.md](docs/topic-authoring.md)
- `codex.html` —— Codex 课程（12 个模块、12 个交互实验）
- `grok.html` —— Grok Build 课程（12 章、10 个交互实验）
- `deepseek.html` —— DeepSeek Harness 课程（12 章、10 个交互实验）
- `pi.html` —— Pi Agent 课程（12 章、12 个交互实验）
- `opencode.html` —— OpenCode 课程（12 章、9 个交互实验）
- `openclaw.html` —— OpenClaw 课程（12 章、9 个交互实验）
- `hermes.html` —— Hermes Agent 课程（12 章、9 个交互实验）
- `src/styles/` —— 设计令牌（tokens）→ 基础（base）→ 版式（layout）→ 装置（machine）
- `src/modules/` —— 各交互教学装置（回合步进机、事件流、沙箱模拟器、上下文计量、平台架构图、Thread 状态机、扩展图谱与客户端交换台）

## 教学装置

| 装置 | 章节 | 讲什么 |
|---|---|---|
| 首屏循环图 | Hero | Agent Loop 的常驻直觉 |
| 回合循环步进机 | 第一章 | 一轮对话从提交到完成的九个阶段 |
| 协议事件流 | 第二章 | Submission / Event 的 JSONL 观感 |
| 工具管线步进器 | 第三章 | 一次工具调用从发现到回注的六个检查点 |
| 沙箱 × 审批模拟器 | 第四章 | 有效权限配置、审批与执行隔离 |
| Prompt 分层检查器 | 第五章 | Base Instructions、动态上下文、活跃历史、工具与输出约束 |
| Transcript × Active Context 实验台 | 第五章 | 独立 rollout、replacement history 与 checkpoint 替换 |
| 平台架构图 | 第六章 | HTTP → 能力/审批/工具 → 内核 → 事件存储 → 租约 |
| Thread 状态实验台 | 第七章 | Thread / Turn / Item 与 start、resume、fork、steer、interrupt |
| 扩展边界图谱 | 第八章 | AGENTS、Memories、Skills、MCP、Apps、Hooks、Subagents |
| 配置覆盖判定器 | 第九章 | 同名配置键在打包默认 / 用户 / 项目 / 会话等来源层里谁赢 |
| 环境 × 沙箱 × 审批对比台 | 第十章 | 同一条命令换一种组合，裁决就换一张面孔 |
| 客户端表面交换台 | 第十一章 | CLI、IDE、App Server、SDK、codex exec 与 GitHub Action |

Grok Build 课程另含架构责任探针、Grok 回合步进机、ACP 事件流、工具管线检查器、副作用路由台、权限与沙箱实验台、Session 演化台、上下文压力表、扩展边界图谱与运行表面交换台。

DeepSeek Harness 课程另含插件责任探针、Turn / Step 事件步进机、事件 → Surface → Model 投影台、系统提示拼装顺序台、工具失败定位器、执行世界交换台、文件边界 × 审批通道实验台、组合层定位器、历史重建 × Compaction 投影台与运行表面交换台。

Pi Agent 课程另含分层责任探针、事件 × Public State 对照台、Prompt 事件步进机、消息队列调度台、Provider 适配交换台、工具批次排序实验、Session Tree 实验台、Context 压缩投影台、扩展责任探针、差分帧对比台与运行表面交换台。

OpenCode 的实验跟踪输入如何入队、模型步骤怎样等待工具、断线后怎样核对 SQLite 中的会话状态，还可以查看审批、提示组装与子任务结果交付。

OpenClaw 课程另含三层循环步进机、续跑裁决走查、状态投影台、resume 注入台、事件源走查、重试预算模拟器、表面接线板、危险 shell 的闸门链与症状定位器。

Hermes Agent 课程另含回合生命周期步进机、Footprint Ladder 判定器、后端交换台、SessionDB 血统投影台、学习触发实验、两代概念映射、投递矩阵、六表面交换台与四症状定位器。

## 事实边界

- [2026 年 11 月的源码核对](docs/source-audit-2026-11-21.md)列出了七个提交、关键更新与教学边界。[9 月核对记录](docs/source-audit-2026-09-23.md)作为历史资料保留。
- 网页只呈现学生需要的机制、运行轨迹、取舍与练习；源码文件、行号和证据映射不再混入课程正文。
- 数字默认值、实验特性和迁移中能力只对对应快照与入口成立；页面会明确区分当前实现、实验能力与教学简化。
- 交互装置用于解释状态变化，不模拟官方 API，也不构成性能、安全或产品能力承诺。

## 技术选型

Vite + 原生 TypeScript，零运行时依赖。动效只用 CSS / WAAPI / IntersectionObserver /
SMIL，全部尊重 `prefers-reduced-motion`；JS 失效时页面退化为完整静态文档。

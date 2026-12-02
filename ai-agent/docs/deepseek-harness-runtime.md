# DeepSeek Harness 运行时教学提纲（课程结构与源码复核）

课程依据 `deepseek-ai/deepseek-harness` 的本地源码快照 `2e39e70496aa02986ca6a820c5d497e816b69d7e`。根、CLI 和 Desktop 清单版本为 `0.2.2-rc.5`，上游 README 将项目标为 developer preview。所有路径均相对于上游仓库。[固定源码快照](https://github.com/deepseek-ai/deepseek-harness/tree/2e39e70496aa02986ca6a820c5d497e816b69d7e)

## 课程结构

课程按“先全局、再押注”组织，共 9 章、10 个实验。第 01 章给出最小 agent 循环的八个故障点和 dsh 的结构：入口、Profile 组装的 Cordis 插件树、插件服务、能力接口，加上每个会话一本只追加的 Session 日志；贯穿全课的原则是架构文档里的“模型可见即已记录”。第 02 至 08 章各讲一个设计押注：一切皆插件（含 `profiles`、`surfaces` 小节）、收件箱与步边界、日志与投影（含 `prompt` 小节）、工具管线、能力接口与沙箱（含 `safety` 小节）、压缩事务、可续联子代理。每章按“场景、朴素做法的失败、dsh 的做法、代价”展开。第 09 章讲检查点、崩溃补齐和请求重试，再用“这个问题谁说了算”回到全局。旧版的十二个章节锚点全部保留为新章或章内小节。

本轮重写新增的论断及其依据：

| 论断 | 固定源码 |
| --- | --- |
| 一切皆插件，包括 agent 循环；不存在需要打补丁的特权内核。 | [架构文档](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/docs/architecture.zh.md#L7-L11) · [循环注册为工厂](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/core/agent-loop/src/index.ts#L335) |
| 模型可见即已记录：每个模型请求都必须能从会话日志重建。 | [会话日志](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/docs/architecture.zh.md#L128-L136) |
| 只有并发分类器明确返回 `true` 才并行，其余一律独占。 | [执行模式](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/core/tools/src/pipeline.ts#L98-L114) |
| 守卫没有放行结果，挂载顺序不能把拒绝翻成放行。 | [ToolGuard](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/core/tools/src/contracts.ts#L403-L410) |
| `compaction/start` 是持久锁，摘要必须比被遮住的内容小。 | [锁](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/compaction/compaction-basic/src/region.ts#L158-L165) · [变小检查](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/compaction/compaction-basic/src/region.ts#L415-L424) |
| `TOOL_OUTCOME_UNKNOWN` 的合成结果告诉模型：只重试只读或幂等操作，否则先核对外部状态或问用户。 | [repair](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/core/session/src/repair.ts#L15-L40) |
| 模型请求重试先写进会话日志，再启动退避计时器。 | [llm-retry](https://github.com/deepseek-ai/deepseek-harness/blob/2e39e70496aa02986ca6a820c5d497e816b69d7e/packages/llm/llm-retry/README.md#L50-L58) |

## 1. 从 Cordis 组合到 Agent（第 02 章）

Profile 依次叠加 bundles、profile patch、home patch 和启动时的 `--patch`。普通配置行按 id 替换整份配置；`preset` patch 在指定声明的 `config.plugins` 内应用操作。`boot()` 创建根 Context、安装 Loader 并挂载 entry tree。用 `dsh --profile web --dump-config` 检查当前组合。源码见 `packages/boot/app-boot/src/profile.ts::composeEntries`、`packages/boot/app-boot/src/index.ts::boot` 和 `docs/architecture.md` 的 Profiles and bundles。

插件用 `ctx.effect()`、`ctx.on()` 把注册绑定到挂载生命周期，卸载时清理。插件兼容性预检优先读取 `engines.dsh`，缺省时检查 DSH peer 范围。不兼容且无版本豁免的条目会收到诊断。检查路径为 `packages/boot/app-boot/src/plugin-compatibility.ts` 和 `compatibility-preflight.ts`。`AgentLoop` 用 `ctx.agents.setFactory(this)` 注入工厂。工厂取得 Session writer，保存构造历史、进入 SessionStore 并完成 `session/created`；随后运行 setup，再发布 `agent/created`，最后放行已排队工作。setup 期间 Session 已可写，但 Agent 尚未发布。若 setup 失败，已存的事实仍可供恢复。源码见 `packages/core/agent-loop/src/index.ts` 和该包 README 的生命周期说明。

## 2. Turn、Inbox 与 Step（第 03 章）

Turn 在第一次认领输入前打开，可以包含零个或多个 Step。`agent/pre-step` 可拒绝或改写输入；拒绝或者首个 enter 被改写为空时，Turn 可以结束而无 Step。每个 Step 承载一次逻辑模型请求以及该请求触发的工具批次，重试可以在同一 Step 内发生。工具结果或新到达的 `next-step` 输入可能触发下一 Step。源码见 `packages/core/agent-loop/src/agent.ts::preStep`、`turn`、`step`。

Inbox 在变更内存队列前追加 `agent/inbox/spliced`。认领时发出实时的 `agent/inbox/claimed` 通知，队列本身从 splice 事件和 `inbox` 投影重建。每个 Turn 开始时取当前所有 next-step 消息和一个 next-turn prompt；续步只取 next-step。停止前的钩子结束后会再检查是否还有 next-step 输入。`idle`、`maintenance` 与 `running` 属于活 Agent 的控制状态。源码见 `packages/core/agent-loop/src/inbox.ts` 和 `agent.ts::runMaintenance`。

## 3. Prompt 与可重建请求（第 04 章 · prompt 小节）

每个 Step 开始时捕获 Session 模型选择，解析当前工具集合，收集 Prompt sections、动态 context 和 variables，再运行 `agent/pre-step`。`SystemPrompt.assemble()` 按 order 和名称排序，默认 Harness identity 的 order 是 `-1000`，deployment persona 前缀是 `0`。`prepareCall()` 固定本次请求所用的 adapter 和能力，之后才记录 system 与已接纳的 user 消息；运行时 sections 可作为 `user/message` 提醒加入。同一 Step 的请求重试保留当步的模型选择、已装配的静态提示和工具集合，刷新运行时状态，并从当前 Surface 重建请求。已接纳的用户消息只在首次尝试时记录。源码见 `packages/core/system-prompt/src/index.ts` 和 `packages/core/agent-loop/src/agent.ts::preStep`、`step`。

System Prompt 经 `system/message` 进入历史。Adapter 能力允许时，可在历史中追加 system 更新；否则更新归到第一个 system 节点。`request/header` 记录模型配置与排序后的工具声明，稳定 envelope 可以继承。`request/context` 在模型路由、上下文窗口或 system 更新能力等字段变化时记录。`buildRequest()` 再使用 `Session.deriveMessages()` 构造冻结请求。源码见 `packages/core/agent-loop/src/agent.ts::buildRequest`、`packages/core/session/src/request-header.ts` 和 `packages/core/agent-loop/README.md`。

## 4. 流式结算、工具执行与回注（第 04、05 章）

`agent/assistant-stream` 发出实时 start/chunk/end 帧。结算时，一条 `assistant/message` 携带已组装消息和 compact timed stream；失败或未形成可投影消息的尝试可落为 `assistant/attempt`，也带 stream。取消发生时，如果已经有可见内容，也可能记录带 `interrupted: true` 的 `assistant/message`。硬崩溃发生在结算前时，已经送到页面的增量可能没有落盘。源码见 `packages/core/agent-loop/src/agent.ts::step`、`packages/core/session/src/surface.ts::deriveEventMessage` 和 `docs/architecture.md` 的 Session log。

选中的 `ToolExecutor` 负责读取请求批次、调度、取消和记录 `tool/call`、`tool/result`。`tools/pre-execute` 可放行、拒绝、取消或请求审批，参数以已记录的值为准。即使通过审批，守卫仍可独立拒绝。执行后由内容投影、后置策略和工具自己的最后一道内容校验收口，`tools/result` 同步通知观察者；观察者失败不改写结果。源码见 `packages/core/tools/src/contracts.ts::PreToolDecision` 和 `pipeline.ts`。Native 执行器允许安全工具并行，exclusive 调用形成屏障，结果按模型顺序提交，较快结果可能等待前面的结果。同进程工具必须响应取消才能及时停止。程序化工具调用（PTC）允许模型通过 `run_code` 调用生成的 TypeScript 工具接口，子调用仍走同一策略链并记 `tool/ptc-dispatch`。下一请求经 Session 投影读到已记录的工具结果。源码见 `docs/tool-execution-pipeline.md`、`packages/core/tool-executor-native/README.md` 和 `packages/core/tool-executor-ptc/README.md`。

## 5. Session 投影、持久化与恢复（第 04、09 章）

`Session.append()` 支持单事件和事件数组，已提交事件保持连续 `seq`。`SurfaceManager` 维护当前消息节点，`deriveMessages()` 折叠这些节点；`user/message`、非空 system/developer/assistant 消息及 `tool/result` 可进入模型历史。`assistant/attempt`、边界和审计事件留在日志。Surface replacement 记录位置与来源事件 seq。其他领域状态由 `ctx.sessionProjections` 的注册单元独立折叠，Web 还接收实时助手帧。源码见 `packages/core/session/src/index.ts::deriveMessages`、`surface.ts::deriveEventMessage`、`packages/session/session-projection/src/index.ts`。

发行 Profile 使用 JSONL 后端，SQLite 是独立的可替换后端。当前逻辑写入格式为 V4，产品清单的 `0.2.2-rc.5` 是另一套版本。`session/event` 表示内存提交；持久层将事件路由给活跃的写句柄，完成 `session/flush` 才经过持久化检查点。JSONL 选择最高的规范格式代际，旧格式写打开才发布新的迁移代际，原代际保留。源码见 `packages/session/session-persistence/README.md`、`packages/session/session-persistence-jsonl/README.md` 和 `docs/session-format-status.md`。

恢复 Agent 时，Loop 通过写句柄读取历史并追加 `interruptedTurnClosers()`。只读冷观察把同一组补齐事件应用到内存。已经记录 `tool/call` 的悬空调用得到 `TOOL_OUTCOME_UNKNOWN`，尚无调用记录的工具得到 `TOOL_NOT_STARTED`，之后补齐未闭合的 `step/end` 和 interrupted `turn/end`。已记录调用时，工具体可能尚未启动，也可能已经成功或失败。写入结果不明时检查工作区或外部系统，按实际效果决定是否重做。源码见 `packages/core/session/src/repair.ts`、`packages/core/agent-loop/src/index.ts::resume` 和 `packages/session/session-persistence/README.md`。

发行 base 挂载的 `session-checkpoint-policy` 分别在模型流启动前、顶层工具开始执行前、下一步的 `agent/pre-step` 上 flush。嵌套工具沿用外层调用的检查点。检查点失败会阻止相应的调用或续步；检查点能证明调用记录留存，外部效果仍需结果或外部系统确认。源码见 `packages/session/session-checkpoint-policy/README.md` 与 `packages/bundle/base/cordis.patch.yml`。

## 6. Compaction 与替换（第 07 章）

`BasicCompactionEngine` 在步间压力评估或标准 context-overflow 恢复路径工作。自动压力判断在可选的剪枝后重新测量。达到 `floor(min(window × thresholdRatio, window − outputBudget − headroom))` 时才进入压力处理，摘要请求有独立输出上限。固定窗口和输出预算不同会改变压缩时点。`selectCompactableRange()` 从历史头部选连续范围，保留近期 tail，保护 tool-call/result 配对。`compaction/start` 作为日志中的锁，摘要生成后重新验证 whole-surface 或 selected-span。成功后记录 `compaction/summary`、替换当前 Surface 的 `user/message` 与 `compaction/end`；这组记录有各自的提交点，补齐或失败可从日志诊断。替换引用原 seq，原事件仍可读取，摘要会损失部分细节。自动路径要求整个 Surface 未变；手动路径检查所选区间及其适用条件。源码见 `packages/compaction/compaction-basic/src/index.ts`、`region.ts::compactSurfaceRegion` 和 `packages/compaction/compaction-tool-result-pruner/src/index.ts`。

## 7. 模型请求重试（第 09 章）

`dsh-llm-retry` 挂在循环的请求错误链上。省略 `retryPolicy` 时为 normal 模式：对 `EMPTY_RESPONSE`、`RATE_LIMIT`、`SERVER`、`TIMEOUT`、`TRANSPORT` 至多重试五次，指数退避从 500 ms 到 10 s。每次重试在等待前先追加不进 Surface 的 `llm/retry` 事件，开始前再追加 `llm/retry-started`；重试在同一个打开的 Turn 里重跑失败的 Step，从同一份持久历史重建请求。失败的部分输出、重试事件和 provider 错误都不进入模型可见历史。源码见 `packages/llm/llm-retry/README.md`。

## 贯穿练习

场景为检查 `config/app.json` 的超时。用合成流依次结算 `assistant/message`，执行 `read`，再让模型决定是否 `edit`，最后检查模型历史中的 `tool/result` 和工作区差异。课堂工具用固定返回值和 token 数。

1. 在事件步进机中标出哪一步只是实时通知，哪一步已经成为 Session 事实。再试一次被 pre-step 阻止的 Turn，解释为何可以有 Turn 而没有 Step。
2. 在投影台依次点实时 chunk、assistant attempt 和已结算消息。预期实时 chunk 不增加事件条数；attempt 只增加事件条数；已结算消息也增加模型消息数。
3. 在工具调度时间线先看“A 慢 · B 快”两种写回方式，再换成中间夹一个独占调用的批次，标出每个结果的提交时刻和等待段。
4. 在投影台先用「模型提议 read」后立即恢复，检查 `TOOL_NOT_STARTED`。再重置并在恢复前记录调用，比较 `TOOL_OUTCOME_UNKNOWN`。第三次先记录结果再恢复，应只补关闭边界。对写操作还需要核对实际副作用。
5. 在 Compaction 投影台选择较小预算，重放到预算超限。显示摘要覆盖的选区、保留的 tail 和仍在日志中的原消息；随后对照源码里的异步稳定性检查。

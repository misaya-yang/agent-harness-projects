# DeepSeek Harness 运行时教学提纲（课程结构与源码复核）

课程依据 `deepseek-ai/deepseek-harness` 的本地源码快照 `741a7ae1a55f760398cf93ae3fd9dbd97cb07e90`。根、CLI 和 Desktop 清单版本为 `0.3.0-alpha.1`，上游 README 将项目标为 developer preview。源码与测试静态核对日期为 2026-12-11（纽约）。浏览器实验使用合成输入。[固定源码快照](https://github.com/deepseek-ai/deepseek-harness/tree/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90)

## 课程结构

课程按“先全局、再押注”组织，共 9 章、10 个实验。第 01 章给出最小 agent 循环的八个故障点和 dsh 的结构：入口、Profile 组装的 Cordis 插件树、插件服务、能力接口，加上每个会话一本只追加的 Session 日志；贯穿全课的原则是架构文档里的“模型可见即已记录”。第 02 至 08 章各讲一个设计押注：一切皆插件（含 `profiles`、`surfaces` 小节）、收件箱与步边界、日志与投影（含 `prompt` 小节）、工具管线、能力接口与沙箱（含 `safety` 小节）、压缩事务、可续联子代理。每章按“场景、朴素做法的失败、dsh 的做法、代价”展开。第 09 章讲检查点、崩溃补齐和请求重试，再用“这个问题谁说了算”回到全局。旧版的十二个章节锚点全部保留为新章或章内小节。

运行时机制及其证据如下。

| 论断 | 固定源码 |
| --- | --- |
| 一切皆插件，包括 agent 循环；不存在需要打补丁的特权内核。 | [架构文档](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/docs/architecture.zh.md#L7-L11) · [循环注册为工厂](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/index.ts#L211-L216) |
| 模型可见即已记录：每个模型请求都必须能从会话日志重建。 | [会话日志](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/docs/architecture.zh.md#L130-L138) |
| 只有并发分类器明确返回 `true` 才并行，其余一律独占。 | [执行模式](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tools/src/pipeline.ts#L163-L181) |
| 守卫没有放行结果，挂载顺序不能把拒绝翻成放行。 | [ToolGuard](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tools/src/contracts.ts#L511-L523) |
| `compaction/start` 是持久锁，摘要必须比被遮住的内容小。 | [锁](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/compaction/compaction-basic/src/region.ts#L158-L165) · [变小检查](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/compaction/compaction-basic/src/region.ts#L420-L429) |
| `TOOL_OUTCOME_UNKNOWN` 的合成结果告诉模型：只重试只读或幂等操作，否则先核对外部状态或问用户。 | [repair](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session/src/repair.ts#L15-L40) |
| 模型请求先登记重试，再启动退避计时器。 | [llm-retry](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/llm/llm-retry/src/index.ts#L160-L189) |

## 1. 从 Cordis 组合到 Agent（第 02 章）

Profile 依次叠加 bundles、profile patch、home patch 和启动时的 `--patch`。普通配置行按 id 替换整份配置；`preset` patch 在指定声明的 `config.plugins` 内应用操作。`boot()` 创建根 Context、安装 Loader 并挂载 entry tree。用 `dsh --profile web --dump-config` 检查当前组合。源码见 [`packages/boot/app-boot/src/profile.ts::composeEntries`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/boot/app-boot/src/profile.ts)、[`packages/boot/app-boot/src/index.ts::boot`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/boot/app-boot/src/index.ts) 和 [`docs/architecture.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/docs/architecture.md) 的 Profiles and bundles。

插件通过 `ctx.effect()` 和 `ctx.on()` 把注册绑定到挂载生命周期。兼容性前置检查优先读取 `engines.dsh`，缺省时检查 DSH peer 范围。`AgentLoop` 注入 Agent 工厂。创建的日志数据、Session 的构造和入 Store、Agent 的 setup 与公开发布具有各自的边界；例如从已有可写 SessionData 创建时，构造失败会关闭数据，恢复会在初始化前存储恢复标记。[工厂注入](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/index.ts#L191-L214) · [从数据创建的测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/tests/create-from-data.spec.ts#L56-L110) · [构造与入 Store 的测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session-store/tests/store-construction.spec.ts#L30-L68)

## 2. Turn、Inbox 与 Step（第 03 章）

Turn 在第一次认领输入前打开，可以包含零个或多个 Step。`agent/pre-step` 可拒绝或改写输入；拒绝或者首个 enter 被改写为空时，Turn 可以结束而无 Step。每个 Step 承载一次逻辑模型请求以及该请求触发的工具批次，重试可以在同一 Step 内发生。工具结果或新到达的 `next-step` 输入可能触发下一 Step。源码见 [`packages/core/agent-loop/src/agent.ts::preStep`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/agent.ts)、`turn`、`step`。

Inbox 投影同时管理排队输入和未结算的认领。每个 Turn 先认领当前所有 next-step 消息和最多一个 next-turn prompt；续步只取 next-step。删除队列项先记 `agent/inbox/spliced`，实时通知另发。`step/start` 结算认领；显式 pre-step 拒绝导致 blocked，失败或停止且未清空时退回 next-turn 队首。写恢复会找回中断 Turn 的未结算认领；分叉只继承仍然排队的输入。停止钩子结束后再次检查 next-step 队列。[投影](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/inbox.ts#L93-L117) · [停止与清空](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/tests/inbox-settlement.spec.ts#L38-L81) · [分叉](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/tests/inbox-settlement.spec.ts#L82-L104) · [Step 开始后准备请求失败](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/tests/inbox-settlement.spec.ts#L129-L140)

## 3. Prompt 与可重建请求（第 04 章 · prompt 小节）

每个 Step 在 pre-step 前快照模型选择和工具注册表。Prompt 先收集并排序候选片段，实际入账以 Session 已记录的来源为基线。变更来源可以携带替换通知，撤下已生效来源会记录退役；来源顺序改变与完整请求缓存需分别检查。第一次尝试才写入已接纳的普通用户消息；重试刷新运行时上下文，同时仅在需要时重建 system，例如中间发生压缩。[Step 快照](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/agent.ts#L285-L312) · [写入与重试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/agent.ts#L428-L460) · [片段准入](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/system-prompt/src/admission.ts#L79-L147) · [增量替换测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/system-prompt/tests/admission.spec.ts#L140-L214)

`request/header` 记录模型配置与排序后的工具声明等请求基线；配置变化或开始新请求序列时可以写新头。`request/context` 记录模型路由、窗口或 system 更新能力变化等上下文。已写入的 Surface 由 `deriveMessages()` 投影为冻结请求。验证时应比较同一序列下的真实请求入口，并把 system 来源更新和动态 user 快照分别查证。[构造请求](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/agent.ts#L637-L721) · [请求头](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session-store/src/request-header.ts) · [压缩后重建与重试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/system-prompt/tests/admission.spec.ts#L936-L970)

## 4. 流式结算、工具执行与回注（第 04、05 章）

`agent/assistant-stream` 发出实时 start/chunk/end 帧。结算时，一条 `assistant/message` 携带已组装消息和 compact timed stream；失败或未形成可投影消息的尝试可落为 `assistant/attempt`，也带 stream。取消发生时，如果已经有可见内容，也可能记录带 `interrupted: true` 的 `assistant/message`。硬崩溃发生在结算前时，已经送到页面的增量可能没有落盘。源码见 [`packages/core/agent-loop/src/agent.ts::step`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/agent-loop/src/agent.ts)、[`packages/core/session/src/surface.ts::deriveEventMessage`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session/src/surface.ts) 和 [`docs/architecture.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/docs/architecture.md) 的 Session log。

`ctx.tools.execute()` 统一承担批次调度、取消、共享策略链和顶层工具记录。Native/PTC 注册表决定当前 Step 可直接调用的入口。显式分类为并行的调用才能重叠，独占调用形成屏障，批次结果按调用顺序提交。PTC 下直接调用只作为绑定出现的工具会先得到 `UNKNOWN_TOOL`，正确入口是 `run_code` 内的 TypeScript 绑定。同一步固定已声明的绑定。子调用沿用策略管线，通过 `tool/ptc-dispatch-start` 和 `tool/ptc-dispatch` 记录开始和结算。程序及结果可以留在日志里，运行时变量和对象引用仍需重建，历史程序不会自动重跑。[共享工具服务](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tools/src/index.ts#L534-L575) · [固定绑定测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tool-registry-ptc/tests/ptc.spec.ts#L336-L377) · [直接调用失败测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tool-registry-ptc/tests/ptc.spec.ts#L2877-L2930) · [PTC 状态边界](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/tool-registry-ptc/README.md)

## 5. Session 投影、持久化与恢复（第 04、09 章）

`Session.append()` 支持单事件和事件数组，已提交事件保持连续 `seq`。`SurfaceManager` 维护当前消息节点，`deriveMessages()` 折叠这些节点；`user/message`、非空 system/developer/assistant 消息及 `tool/result` 可进入模型历史。`assistant/attempt`、边界和审计事件留在日志。Surface replacement 记录位置与来源事件 seq。其他领域状态由 `ctx.sessionProjections` 的注册单元独立折叠，Web 还接收实时助手帧。源码见 [`packages/core/session-store/src/index.ts::deriveMessages`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session-store/src/index.ts)、[`packages/core/session/src/surface.ts::deriveEventMessage`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session/src/surface.ts)、[`packages/session/session-projection/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-projection/src/index.ts)。

发行 Profile 使用 JSONL 后端，SQLite 是独立的可替换后端。当前逻辑写入格式为 V4，产品清单的 `0.3.0-alpha.1` 是另一套版本。`session/event` 表示内存提交；持久层将事件路由给活跃的写句柄，完成 `session/flush` 才经过持久化检查点。JSONL 选择最高的规范格式代际，旧格式写打开才发布新的迁移代际，原代际保留。源码见 [`packages/session/session-persistence/README.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-persistence/README.md)、[`packages/session/session-persistence-jsonl/README.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-persistence-jsonl/README.md) 和 [`docs/session-format-status.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/docs/session-format-status.md)。

通过 SessionData 层打开持久日志。写打开检查并追加 `interruptedTurnClosers()` 后才交给 SessionStore 构造；只读观察只在内存中应用补齐。已记录 `tool/call` 的悬空调用得到 `TOOL_OUTCOME_UNKNOWN`，无调用记录的得到 `TOOL_NOT_STARTED`，之后闭合 Step 和 Turn。分叉另有同名错误：分叉前缀没有调用记录仍可能在父会话后缀发生过，不能仅凭分叉记录断言外部副作用不存在。[存储数据的读写打开](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-data-persisted/src/index.ts#L74-L117) · [补齐与分叉语义](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session/src/repair.ts#L15-L96) · [工具尾部测试](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/core/session/tests/repair.spec.ts)

发行 base 挂载的 `session-checkpoint-policy` 分别在模型流启动前、顶层工具开始执行前、下一步的 `agent/pre-step` 上 flush。嵌套工具沿用外层调用的检查点。检查点失败会阻止相应的调用或续步；检查点能证明调用记录留存，外部效果仍需结果或外部系统确认。源码见 [`packages/session/session-checkpoint-policy/README.md`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-checkpoint-policy/README.md) 与 [`packages/bundle/base/cordis.patch.yml`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/bundle/base/cordis.patch.yml)。

## 6. Compaction 与替换（第 07 章）

`BasicCompactionEngine` 在步间压力评估或标准 context-overflow 恢复路径工作。自动压力判断在可选的剪枝后重新测量。达到 `floor(min(window × thresholdRatio, window − outputBudget − headroom))` 时才进入压力处理，摘要请求有独立输出上限。固定窗口和输出预算不同会改变压缩时点。`selectCompactableRange()` 从历史头部选连续范围，保留近期 tail，保护 tool-call/result 配对。`compaction/start` 作为日志中的锁，摘要生成后重新验证 whole-surface 或 selected-span。成功后记录 `compaction/summary`、替换当前 Surface 的 `user/message` 与 `compaction/end`；这组记录有各自的提交点，补齐或失败可从日志诊断。替换引用原 seq，原事件仍可读取，摘要会损失部分细节。自动路径要求整个 Surface 未变；手动路径检查所选区间及其适用条件。源码见 [`packages/compaction/compaction-basic/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/compaction/compaction-basic/src/index.ts)、`region.ts::compactSurfaceRegion` 和 [`packages/compaction/compaction-tool-result-pruner/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/compaction/compaction-tool-result-pruner/src/index.ts)。

## 7. 模型请求重试（第 09 章）

`dsh-llm-retry` 挂在请求错误链上。normal 默认共享五次预算，覆盖空响应、非法工具参数、限流、服务端错误、超时和传输错误。指数退避默认 500 ms 到 10 s，带抖动，可采用符合边界的 Provider Retry-After。插件在等待前追加 `llm/retry`，等待结束才追加 `llm/retry-started`，该监听器没有在等待前显式 flush。已有请求检查点位于模型流启动前。普通失败的部分输出与重试事件留作诊断。当日志只有已安排事件时，还无法认定下一次请求已经发出。[重试策略](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/llm/llm-retry/README.md#L46-L55) · [实现](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/llm/llm-retry/src/index.ts#L160-L189) · [检查点](https://github.com/deepseek-ai/deepseek-harness/blob/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90/packages/session/session-checkpoint-policy/src/index.ts#L18-L78)

## 贯穿练习

场景为检查 `config/app.json` 的超时。用合成流依次结算 `assistant/message`，执行 `read`，再让模型决定是否 `edit`，最后检查模型历史中的 `tool/result` 和工作区差异。课堂工具用固定返回值和 token 数。

1. 在事件步进机中标出哪一步只是实时通知，哪一步已经成为 Session 事实。再试一次被 pre-step 阻止的 Turn，解释为何可以有 Turn 而没有 Step。
2. 在投影台依次点实时 chunk、assistant attempt 和已结算消息。预期实时 chunk 不增加事件条数；attempt 只增加事件条数；已结算消息也增加模型消息数。
3. 在工具调度时间线先看“A 慢 · B 快”两种写回方式，再换成中间夹一个独占调用的批次，标出每个结果的提交时刻和等待段。
4. 在投影台先用「模型提议 read」后立即恢复，检查 `TOOL_NOT_STARTED`。再重置并在恢复前记录调用，比较 `TOOL_OUTCOME_UNKNOWN`。第三次先记录结果再恢复，应只补关闭边界。对写操作还需要核对实际副作用。
5. 在 Compaction 投影台选择较小预算，重放到预算超限。显示摘要覆盖的选区、保留的 tail 和仍在日志中的原消息；随后对照源码里的异步稳定性检查。

6. 在事件步进机比较拒绝、停止和停止且清空。只有停止而保留队列会把未结算的认领退回。对照测试，再检查 `step/start` 后发生的准备失败。
7. 在系统提示装配台依次挂 repo-rules、audit-note 和 shell-rules。核对排序中间新增的 shell-rules 单独入账，再卸载并核对退役通知。

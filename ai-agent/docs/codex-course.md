# Codex 课程源码复核

本轮以 `openai/codex` 主线的 `6fd58416e3134633539641d74755b177b0342a5a` 为准。Git 记录的提交时间为 2026-11-22 02:21 UTC，即纽约时间 11 月 21 日 21:21。本地是浅检出，该提交没有精确匹配的发行标签。课程上一版基线为 `498d40b29f60`，2026-09-23 的源码增量审校另有历史记录。 [本轮源码提交](https://github.com/openai/codex/commit/6fd58416e3134633539641d74755b177b0342a5a)


## 课程结构

课程按“先全局、再押注”组织，共 8 章、12 个实验。第 01 章给出最小 agent 循环的七个故障点和 Codex 的四层结构（客户端、App Server、Core、执行宿主，加每个会话一本 rollout）。第 02 至 07 章各讲一个设计押注：回合由内核判停、两份账、安全三轴、工具按需公布与有序回填、一核多壳、扩展与子代理只收紧边界。每章都按“问题、朴素做法的失败、Codex 的做法、代价”展开。第 08 章讲失败与重试，再回到全局图。旧版的 `protocol`、`state`、`extensions`、`surfaces`、`environments` 锚点保留为章内小节，旧链接仍可到达。

本轮重写新增的论断及其依据：

| 论断 | 固定源码 |
| --- | --- |
| 续跑条件是 `model_needs_follow_up \|\| has_pending_input`。 | [续跑等式](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L757) |
| Linux 沙箱由 seccomp、no_new_privs 与 bubblewrap 文件系统隔离组成；macOS 使用 Seatbelt；Windows 有独立的沙箱 crate。 | [Linux 沙箱](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/linux-sandbox/src/lib.rs#L1-L5) · [Seatbelt](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/protocol/src/sandbox.rs#L41) · [Windows 沙箱](https://github.com/openai/codex/tree/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/windows-sandbox-rs) |
| App Server 协议结构体同时派生 JSON Schema 与 TypeScript 类型。 | [协议类型派生](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/turn.rs#L31) |
| Guardian 准备不出审查证据时按拒绝处理。 | [审查准备失败](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/guardian/review_request.rs#L243-L248) |
| 凭据代管时，子进程环境里是占位值，出口处再替换成真实凭据。 | [占位值替换](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/network-proxy/src/credential_broker/replacement.rs#L9-L40) |

## 动手核对

| 问题 | 看什么 | 固定源码 |
| --- | --- | --- |
| 测试退出 0 后，为什么回合还在执行？ | 从 `turn_start_inner` 追到 `run_turn`，在后者搜索 `model_needs_follow_up\|has_pending_input`，接着观察收尾 hook 与最终状态。命令退出码、采样结束和回合终态分别记账。 | [请求入口](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/src/request_processors/turn_processor.rs#L582) · [核心回合循环](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L742) |
| 在途请求如何避免发给已经换掉的回合？ | `turn/steer` 检查 `expectedTurnId`。受理后等后续采样采用输入。定向 `turn/interrupt` 核对目标 Turn，待目标完成或中断后回复。用终态和宿主状态分别确认回合与实际副作用。 | [Steer 参数](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/turn.rs#L331) · [定向取消](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/src/request_processors/turn_processor.rs#L1565-L1644) · [中断收尾](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tasks/mod.rs#L1191) |
| 多个并行工具倒序返回，历史会怎样写入？ | `ToolRouter` 识别响应项和工具类型，handler 处理参数。模型并行工具路径通过 `FuturesOrdered` 管理在途结果。用 call ID 核对启动、结束和写入顺序。 | [工具路由](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/router.rs#L285) · [在途结果队列](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L3215) |
| 为什么一次权限拒绝会返回模型而没有弹窗？ | 分别核对 `PermissionProfile`、命令规则、`AskForApproval` 与调用请求。普通 `on-request` 执行失败通常结束当前尝试，受管网络可进入专用路径，模型也能另行明确申请权限。 | [有效权限表示](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/protocol/src/models.rs#L428) · [审批枚举](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/protocol/src/protocol.rs#L1206) · [执行失败后的处理](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/orchestrator.rs#L451) |
| 工具日志完整保存，为什么模型只读到片段？ | `record_annotated_items` 保留原 rollout 负载并按预算写入活跃历史。窗口轮换检查预算和后台候选，再根据供应商能力与功能开关选择压缩路径。 | [活跃历史](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/context_manager/history.rs#L649) · [轮换判定](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L807) · [压缩分支](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L1886) |
| 断线重连，怎样补齐丢掉的 Item？ | 恢复已有线程后，客户端可以用 `thread/turns/list` 和 `thread/items/list` 分页获取历史，并用 ID 对齐实时通知。指定 Turn 时可以用 Item ID 作游标锚点。Core 重建模型工作集有自己的检查点逻辑。 | [恢复参数](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L448) · [Item 分页参数](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L1963) · [Core 历史重建](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/rollout_reconstruction.rs#L226) · [ThreadStore](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/thread-store/src/store.rs#L158) |
| MCP 表单回复应匹配哪个 ID？ | App Server 反向请求的 JSON-RPC ID 由客户端原样应答。Core 用上游 MCP server 与请求 ID 关联等待者，`turnId` 可以为空。 | [协议类型](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/mcp.rs#L445) · [App Server 桥接](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/src/bespoke_event_handling.rs#L922) · [Core 等待与解析](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/mcp.rs#L791) |
| 已有 Thread 怎样通过协议读取记忆？ | 实验方法 `thread/memory/read` 读取已加载 Thread 当前解析到的记忆版本。返回空值时检查版本、开关和摘要状态。授权证据的保留有自己的范围与预算。 | [Thread memory summary](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/README.md#L25) · [保留证据](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/history/src/retained_context.rs#L32) |
| 子代理是否可以只继承最近两轮？ | MultiAgentV2 暴露 `all`（默认）与 `none`。旧正整数输入保留解析兼容性，实际选择筛选后的完整父历史。跨 Agent 消息的入队、持久化和后续采样分别观察。已从本地卸载的目标可先仅排队，触发后续任务时才走重新加载。 | [工具 schema](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/handlers/multi_agents_spec.rs#L665) · [兼容解析](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs#L221) · [继承过滤测试](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/agent/control_tests.rs#L2864) · [消息持久化测试](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/mail_publication_tests.rs#L8) |
| 改环境选择会影响哪一轮？ | 对比 `thread/start.environments` 的省略、空数组和非空数组，再检查 `turn/settings/update` 与 `thread/settings/update` 的生效范围。 | [场景说明](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/README.md#L575) · [线程选择参数](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L137) |
| Python SDK 和 TypeScript SDK 后面是同一个入口吗？ | 在 Python SDK 追子进程参数 `app-server --listen stdio://`，在 TypeScript SDK 追 `exec` 与 JSONL。通过所运行二进制的 `codex app-server generate-json-schema` 核对字段。 | [Python SDK](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/sdk/python/src/openai_codex/client.py#L215) · [TypeScript SDK](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/sdk/typescript/src/exec.ts#L95) |

## 容易误用的两个恢复接口

- **缩短会话历史。** 快照移除了 `thread/rollback`。该方法的新请求走未知方法分支，旧 rollout 中的 `ThreadRolledBack` 事件仍可重放。当前 `thread/revert({threadId, beforeTurnId})` 用于已持久化的分页线程，保留指定 Turn 之前的前缀。返回的 Thread 不含历史 Turn，可使用响应里的游标分页补齐。文件改动需要在执行环境中另行处理。 [移除说明](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/README.md#L609-L618) · [Revert 契约](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L1354-L1383) · [服务端重载保留历史](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/app-server/src/request_processors/thread_processor.rs#L2465-L2505)
- **重试模型请求。** 重试分支用当前工作历史构建请求。启用执行记录捕获且数据仍可用时，可附上执行元数据。这个元数据有自己的生效条件和保留范围。核对工具副作用时，须比较实际操作和写入记录的时序。 [重建请求](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/session/turn.rs#L2140-L2174) · [执行元数据的开关与保留路径](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs#L111-L173)

## 在实验中检验边界

| 章节与动作 | 观察结论 |
| --- | --- |
| 第 02 章 · 提交 Steer，推进到下一次采样 | 受理时仍是同一个 Turn。工作集到后续采样才采用新增约束；定向取消与工具是否产生实际副作用还需分别核对。 |
| 第 04/05 章 · 运行离线测试示例，再选择受限沙箱、跨界写入和 `on-request` | 离线测试示例在现有权限下执行；普通越界尝试先失败，只有另行请求才进入审批。 |
| 第 03 章 · 在两份账实验台写入长输出、压缩、断线恢复 | 长输出原样进入 rollout，写进活跃历史时截断；压缩只在 rollout 追加一行事件，活跃历史整段换成检查点；恢复时界面读全部记录，Core 只从最新检查点重放。 |
| 第 03 章 · 连续追加示例回合，多次触发压缩 | 手动压缩和达到阈值进入同一教学模型，但有独立触发日志。替换旧检查点，近期示例回合保留，累计日志刻度不随压缩下降。 |
| 第 07 章 · 选择已卸载的目标，切换排队与唤醒 | 在该本地卸载情形下，排队可保留来信，唤醒走恢复与交付。任务留在主线时，实验不会显示虚构的派生流程。 |

异步用户交互工具和跨 Agent 消息是不同链路。前者给客户端产生异步 Item，并返回 `accepted`；后者在代理间转交输入，分入队和触发 Turn 两种。MCP HTTP 表单回复还要区分 App Server 的反向请求关联、MCP 侧等待项和传输层 HTTP 确认。 [异步用户输入](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/tools/handlers/request_user_input_async.rs#L131-L148) · [代理消息](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/core/src/agent/control/api.rs#L135-L190) · [MCP HTTP 回复处理](https://github.com/openai/codex/blob/6fd58416e3134633539641d74755b177b0342a5a/codex-rs/rmcp-client/src/http_client_adapter.rs#L327-L359)

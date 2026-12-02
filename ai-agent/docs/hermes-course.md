# Hermes Agent 是怎么设计的 · 源码伴读

本课以 `NousResearch/hermes-agent` 主线提交 `c7a3fe245d6bf610f73ff555d57e4ed632f8ded8` 为样本（提交者时间 `2026-11-21T16:54:29-08:00`）。版本字段 `0.0.0` 是 checkout 占位值。包元数据为 MIT，Python 范围 `>=3.11,<3.15`。 [提交](https://github.com/NousResearch/hermes-agent/commit/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8) · [包元数据][pyproject] · [版本解析][version]

页面结构：第 01 章全局图，第 02–08 章各讲一个设计押注，第 09 章讲失败与全貌。交互实验是教学模拟；直接证据来自这个提交里 Git 跟踪的源码与文档。下面按章列出页面论断与出处，旧 id（`transports tools environments state learning skills compaction gateway cron surfaces practice`）仍挂在对应章或小节上。

贯穿全课的原则“已经发出的不改写，没有确认的不假定”由两部分组成：仓库开发指南里写明的两条不变量（提示缓存不可侵犯、核心是窄腰），以及从恢复代码读出的“没有回执的副作用记为 UNKNOWN”。 [不变量][invariants] · [悬空调用恢复][orphan]

## 01 全局图 `#overview`

- 一个 agent 核心跑在 CLI、TUI、桌面、ACP、MCP 和消息网关上，能力靠插件和技能加在边缘。 [不变量][invariants] · [Classic CLI 接入][classic]
- 四层：宿主 → SessionAuthority → AIAgent（回合门面、通用循环、transport、错误分类、提示与压缩）→ 执行后端；外加每个 profile 一份 `state.db` 和后台复盘、完成队列、cron。 [AIAgent 组合][agent-shape] · [本地会话][local-sessions] · [环境工厂][env] · [存储装配][persistence]
- 实验 `hm-overview`：八个故障点 × 组成，纯点击。

## 02 回合主人 `#loop`（DESIGN 01）

- 回合门面在通用循环前准入跨进程回合租约：TTL 300 秒，执行期间由定时器续租，等待上限 1,800 秒，准入失败返回中断或超时的提前结果；租约丢失有独立原因。 [租约文件][lease-file] · [租约准入][lease] · [回合门面][facade]
- 序章、循环、尾声；调用上限、迭代预算（默认 500，与子代理共享）和一次收尾机会。 [回合阶段][loop] · [迭代预算][iter-budget] · [AIAgent 组合][agent-shape] · [文本收尾][text] · [最终提交][finalizer]
- steer、redirect、interrupt、queue 四条通道；工具执行中 redirect 改走 steer。 [中断与改向][steer] · [请求准备][prep]
- steer 作为独立用户行跟在工具结果后，不拼进已持久化的工具行。 [独立用户行][steer-row]
- 实验 `hm-loop`：十步步进机，第 8 步包含再次请求模型。

## 03 先记账 `#state`（DESIGN 02）

- 工具批执行前先持久化调用块，写入失败以 `session_persistence_failed` 退出，不执行工具。 [执行前持久化][persist-before] · [工具批][tool-round]
- 恢复时：全只读的悬空尾巴丢弃；含副作用调用的整块保留，副作用调用补 `unknown`、只读调用补 `none`。注释记录了 `docker restart` 引发的无限重启循环。 [悬空调用恢复][orphan] · [未闭合工具回放][replay-cleanup]
- 只读白名单 12 个工具，未知、插件与 MCP 工具默认视为可能有副作用。 [只读白名单][no-effect]
- 规范转录与 `api_content` 分开；默认每 profile 一个 SQLite `state.db`，FTS5 与 trigram 搜索。 [存储契约][storage-doc] · [装配入口][persistence] · [SQLite 索引][fts] · [兼容接口][shim]
- 实验 `hm-recovery`：批类型 × 崩溃时刻 × 记账顺序。

## 04 工具批 `#tools`（DESIGN 03，含小节 `#environments`）

- 非法调用只对应一条失败结果；按工具声明与实际作用域切段，后面的调用不越过前面的屏障，结果顺序与副作用边界等同串行；解析失败的参数成为屏障。 [工具批][tool-round] · [批次分段][tool-planner]
- 单条结果默认 100,000 字符、MCP 50,000、每轮至多 200,000、预览 1,500；`read_file` 阈值钉为无穷大以免 persist → read → persist 循环。 [阈值][budget] · [溢写][spill]
- `web_extract`、`web_search`、`browser_*`、`mcp_*` 结果包入大小写不敏感的不可信分隔标记，32 字符以下跳过。 [不可信包裹][untrusted]
- 工具发现与探测缓存（失败时 60 秒内沿用最近成功结果）；Tool Search 默认 `threshold_pct=5`、`listing_max_tokens=4000`；桥接调用仍校验会话工具面和参数。 [工具发现][registry] · [探测缓存][probe] · [默认值][tool-defaults] · [资格与激活][tool-search] · [桥接分发][dispatch]
- Footprint Ladder。 [六级阶梯][ladder]
- 六个内置执行后端，Singularity / Apptainer 迁到插件；Modal、Vercel 快照依赖持久配置，Daytona 停启与文件同步；审批的硬阻断；Docker 出口代理注入真实凭据；Gateway hook 信任边界。 [环境工厂][env] · [执行入口][execute] · [迁移登记][singularity] · [Modal][modal] · [Daytona][daytona] · [Vercel][vercel] · [执行安全][exec-security] · [Docker 出口注入][docker-egress]
- 实验 `hm-decision`、`hm-envs`。

## 05 缓存前缀 `#compaction`（DESIGN 04）

- 系统提示字节不变；中途内容走用户消息或工具结果（技能斜杠命令、子目录 AGENTS.md 提示）；改变提示状态的命令推迟到下一会话，`--now` 显式立即生效。 [字节不变][prompt-stable] · [不变量][invariants]
- stable → context → volatile 三层；context 层共享项目文件排在 worktree 相关内容之前。 [三层提示][prompt-tiers]
- `pre_llm_call` 与外部召回追加到当前用户消息；记忆快照在 volatile 层，中途写盘要等重建。 [调用时注入][prompt-calltime]
- 压缩：先剪旧工具结果（不调模型），再选边界、用辅助模型写结构化摘要，在租约或栅栏下提交；网关卫生 85%，ContextCompressor 50%；窗口小于 512,000 时比例至少 75%，再乘扣除输出预留的输入预算。 [压缩流程][compress-flow] · [阈值计算][threshold] · [预检入口][preflight] · [提交逻辑][commit-compaction] · [缓存与压缩设计][cache-doc]
- 连续两次 provider 确认无效触发重复压缩保护；微压缩默认关闭。 [微压缩取舍][micro]
- 原地压缩与滚动到子段；两种恢复范围的行数保护，默认 20,000（`sessions.max_resume_messages`，0 关闭）。 [原地写入][in-place] · [血缘解析][resume] · [两种恢复范围][resume-scope] · [限制配置][limits]
- 实验 `hm-state`。

## 06 后台学习 `#learning`（DESIGN 05，含小节 `#skills`）

- `memory.nudge_interval` 与 `skills.creation_nudge_interval` 默认 10；记忆按用户回合、技能按迭代计数且要求 `skill_manage` 可用；重置时机不同。 [默认间隔][learning-defaults] · [记忆触发][memory] · [技能计数][prep] · [技能信号][skills-due]
- 收尾派发条件；后台按快照运行，可等本地模型空闲；前台新回合可取消或中断复盘；写入审批只延迟、不静默拒绝。 [收尾派发][finalizer] · [快照与工作线程][background] · [前台优先][cancel-review] · [写审批][write-gate]
- 技能索引按需披露；插件 hook、middleware、能力声明与哈希复核；进程内代码与 Gateway hook 以宿主权限运行。 [技能索引][skill-index] · [插件指南][plugin-doc] · [能力授权][capability-consent] · [信任边界][exec-security]
- 实验 `hm-learn`（只算技能条件）。

## 07 一权威多窗 `#gateway`（DESIGN 06）

- Classic CLI、Ink TUI、Desktop 是共享网关的会话客户端；一次性 ticket 连接 WebSocket，请求优先交给会话所有者连接。 [Classic CLI 接入][classic] · [WebSocket 分发][ws] · [兼容回退][fallback]
- `session.create` 的请求 id、`prompt.submit` 的耐久准入回执、`session.detach`、`session.resume`；审批需订阅者具备审批能力并匹配执行世代与 prompt id；逻辑 id 跨物理转录轮换延续；此前留下 UNKNOWN 时准入队列不把后续项当作安全接续。 [本地会话协议][local-sessions] · [提交与订阅][authority] · [审批响应][approval-response] · [断线条件][orphan-close] · [控制 RPC][controls] · [存储协作][coordination]
- 消息平台路由键；多 profile 作用域绑定；回合之外必须显式绑定 profile，否则静默泄漏到默认 profile。 [平台路由键][route] · [作用域绑定][profile] · [凭据作用域][scope] · [显式绑定][profile-bind]
- 实验 `hm-surfaces`；场景卡“多客户端接续”。

## 08 异步回流 `#cron`（DESIGN 07，含小节 `#surfaces`）

- 后台委派立即返回句柄，完成事件进共享完成队列，空闲时作为新回合出现，从不在回合中途插入；无耐久消费者时降级为同步。投递最多 8 次，重放窗口 48 小时，认领 300 秒后可被接管。 [新回合][async-newturn] · [异步委派][async] · [投递限额][delivery-limits]
- cron 在自己的会话里运行；到期、执行、发送分别追踪；一次性任务 120 秒宽限与 rearm；固定目标 `webhook`、`wecom_callback`，其余靠插件 `cron_deliver_env_var`；Webhook 可选镜像。 [独立会话][steer-row] · [Cron 技术说明][cron-doc] · [Tick][tick] · [Rearm][rearm] · [固定目标][cron-fixed] · [插件识别][cron-platforms] · [Telegram][telegram] · [ntfy][ntfy] · [Raft][raft] · [Webhook 镜像][webhook]
- `delegate_task`：独立子会话，默认派生深度 1、并发 10，看门狗（工具外 450 秒、工具内 1,200 秒）；摘要预算与字符上限；实时控制检查身份链与耐久血缘；重启后在途执行可为 UNKNOWN，显式自动恢复才重新准入。 [子代理构建][delegate] · [派生与并发默认][delegate-defaults] · [监测无进展][delegate-watchdog] · [异步准入][async-admission] · [重启与自动恢复][delegate-restart] · [客户端协议][programmatic] · [MCP 插件目录][mcp] · [Codex 工具桥][codex-mcp]
- 实验 `hm-cron`；场景卡“可选投递镜像”。

## 09 失败与全貌 `#practice`（CLOSING，含小节 `#transports`）

- `FailoverReason` 31 种；`rate_limit` 退避后轮换，`upstream_rate_limit` 切备用模型（key 健康），`context_overflow` 去压缩；`ClassifiedError` 带 `retryable`、`should_compress`、`should_rotate_credential`、`should_fallback`。 [失败原因][error-reasons] · [异常分类][error]
- 主 OpenAI 兼容与 Anthropic 客户端的重试归 Hermes，`agent.api_max_retries` 默认 3；四种内置 transport 方言，插件可注册更多。 [重试配额][api-retries] · [主客户端重试归属][openai-retry] · [Transport 注册][transport] · [请求阶段][api]
- `codex_app_server` 回合与回退条件。 [回合分派][codex] · [Codex 子进程会话][codex-session] · [回退条件][codex-fallback]
- 实验 `hm-atlas`：四症状的第一条证据；收尾静态图“谁说了算”。

[pyproject]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/pyproject.toml#L5-L18
[version]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/hermes_cli/version_info.py#L293
[facade]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_facade.py#L21-L98
[lease]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_facade_lease.py#L315
[loop]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/conversation_loop.py#L1720-L1780
[text]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_final_response.py#L106
[finalizer]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_finalizer.py#L621-L649
[steer]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/interrupt_control.py#L310-L375
[prep]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_iteration_prep.py#L144-L181
[transport]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/transports/__init__.py#L18-L54
[api]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_api_call.py#L46-L160
[error]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/error_classifier.py
[codex]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/conversation_loop.py#L1589-L1616
[codex-session]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/transports/codex_app_server_session.py#L208
[registry]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/registry.py#L121-L165
[probe]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/registry.py#L483-L552
[tool-defaults]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/hermes_cli/config_defaults.py#L1930-L1958
[tool-search]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/tool_search.py#L153-L225
[dispatch]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/model_tools.py#L730-L775
[ladder]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/AGENTS.md#L58-L60
[tool-round]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_tool_round.py#L50-L231
[env]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/terminal_tool_backends.py#L281-L324
[execute]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/environments/base.py#L739
[singularity]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/hermes_cli/left_core_migration.py#L605-L615
[modal]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/environments/modal.py#L401-L433
[daytona]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/environments/daytona.py
[vercel]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/environments/vercel_sandbox.py#L270-L293
[persistence]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence_assembly.py#L172-L226
[fts]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/sqlite/_schema_ddl.py#L756-L780
[shim]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/hermes_state.py#L1-L10
[storage-doc]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/session-storage.md
[commit-compaction]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/conversation_compression.py#L3532-L3670
[in-place]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/sqlite/conversation/_store/messages.py#L845-L888
[resume]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/sqlite/conversation/_store/messages.py#L1424-L1463
[resume-scope]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/sqlite/conversation/_store/messages.py#L1718-L1740
[limits]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/storage_limits.py#L1-L24
[learning-defaults]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/agent_init.py#L1143-L1223
[memory]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_context.py#L819-L827
[skills-due]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/review_signals.py#L33-L51
[background]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/run_agent.py#L787-L860
[cancel-review]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/background_review.py#L195-L245
[write-gate]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/write_approval.py#L204
[skill-index]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/prompt_builder.py#L1242-L1283
[plugin-doc]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/plugins/index.md
[threshold]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/context_compressor.py#L2615-L2666
[preflight]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_preflight_gate.py#L20-L102
[cache-doc]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/context-compression-and-caching.md
[micro]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/micro-compaction.md#L12-L26
[classic]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/gateway-classic-cli.md#L7-L35
[ws]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tui_gateway/ws.py#L379-L408
[fallback]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tui_gateway/ws_legacy_fallback.py
[local-sessions]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/gateway-local-sessions.md#L18-L51
[authority]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/session_authority.py
[controls]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/session_controls.py#L779-L1006
[coordination]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/sqlite/authority/coordination.py#L195-L314
[route]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/session.py#L722-L790
[profile]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/run.py#L1782-L1836
[scope]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/AGENTS.md#L153-L181
[async]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/async_delegation.py
[cron-doc]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/cron-internals.md
[tick]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/cron/scheduler_tick.py#L33-L85
[rearm]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/cron/jobs.py#L2239-L2296
[cron-fixed]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/cron/scheduler_delivery.py#L27-L30
[cron-platforms]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/cron/scheduler_delivery.py#L412-L427
[telegram]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/plugins/platforms/telegram/adapter.py#L6632
[ntfy]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/plugins/platforms/ntfy/adapter.py#L369
[raft]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/plugins/platforms/raft/adapter.py
[webhook]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/platforms/webhook.py#L1086-L1106
[delegate]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/delegate_tool.py
[programmatic]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/programmatic-integration.md
[mcp]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/plugin-catalog/mcp-serve.yaml#L1-L14
[codex-mcp]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/transports/hermes_tools_mcp_server.py
[api-retries]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/agent_init.py#L1273-L1284
[openai-retry]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/agent_runtime_helpers.py#L1616-L1624
[codex-fallback]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_recovery.py#L1759-L1782
[tool-planner]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/tool_dispatch_helpers.py#L184-L260
[exec-security]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/user-guide/security.md
[docker-egress]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/environments/docker_egress.py#L221-L234
[replay-cleanup]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/replay_cleanup.py#L73-L143
[capability-consent]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/hermes_cli/plugin_capabilities.py#L140-L222
[orphan-close]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/session_authority.py#L432-L461
[approval-response]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/gateway/session_authority.py#L1108-L1121
[delivery-limits]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/persistence/authority/coordination.py#L79-L84
[delegate-defaults]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/delegate_tool_config.py#L19-L30
[delegate-watchdog]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/delegate_tool_child_run.py#L1022-L1100
[async-admission]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/delegate_tool_dispatch.py#L479-L525
[delegate-restart]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/user-guide/features/delegation.md#L553-L583
[invariants]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/AGENTS.md#L10-L25
[profile-bind]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/AGENTS.md#L127-L132
[agent-shape]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/AGENTS.md#L5-L19
[iter-budget]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/AGENTS.md#L22-L35
[prompt-stable]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/AGENTS.md#L57-L63
[steer-row]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/AGENTS.md#L64-L68
[compress-flow]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/AGENTS.md#L81-L91
[lease-file]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_facade_lease.py#L1-L28
[persist-before]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/turn_tool_round.py#L130-L155
[orphan]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/replay_cleanup.py#L74-L148
[no-effect]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/tool_result_classification.py#L12-L24
[budget]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/budget_config.py#L8-L21
[spill]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/tool_result_storage.py#L1-L6
[untrusted]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/tool_dispatch_helpers.py#L440-L483
[prompt-tiers]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/prompt-assembly.md#L26-L46
[prompt-calltime]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/website/docs/developer-guide/prompt-assembly.md#L270-L286
[async-newturn]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/tools/async_delegation.py#L1-L8
[error-reasons]: https://github.com/NousResearch/hermes-agent/blob/c7a3fe245d6bf610f73ff555d57e4ed632f8ded8/agent/error_classifier.py#L35-L94

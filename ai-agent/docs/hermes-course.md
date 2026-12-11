# Hermes Agent 是怎么设计的 · 源码伴读

本课以 `NousResearch/hermes-agent` 主线提交 `56b897886c4709c56b915c6e8b3bf90654052fca` 为样本（提交者时间 `2026-12-11T17:22:45-06:00`，纽约核查日 `2026-12-11`）。版本字段 `0.0.0` 是 checkout 占位值。包元数据为 MIT，Python 范围 `>=3.11,<3.15`。 [提交](https://github.com/NousResearch/hermes-agent/commit/56b897886c4709c56b915c6e8b3bf90654052fca) · [包元数据][pyproject] · [版本解析][version]

页面结构：第 01 章全局图，第 02–08 章各讲一个设计押注，第 09 章讲失败与全貌。交互实验是教学模拟；证据来自该提交里 Git 跟踪的源码、测试与开发约束。这里只做静态核查，测试链接指向上游用例的断言。下面按章列出页面论断与出处，旧 id（`transports tools environments state learning skills compaction gateway cron surfaces practice`）仍挂在对应章或小节上。

贯穿全课的原则“已经发出的不改写，没有确认的不假定”由两部分组成：仓库开发指南里写明的两条不变量（提示缓存不可侵犯、核心是窄腰），以及从恢复代码读出的“没有回执的副作用记为 UNKNOWN”。 [不变量][invariants] · [悬空调用恢复][orphan]

## 01 全局图 `#overview`

- 一个 agent 核心跑在 CLI、TUI、桌面、ACP、MCP 和消息网关上，能力靠插件和技能加在边缘。 [不变量][invariants] · [共享网关客户端][classic]
- 四层：宿主 → SessionAuthority → AIAgent（回合门面、通用循环、transport、错误分类、提示与压缩）→ 执行后端；外加每个 profile 一份 `state.db` 和后台复盘、完成队列、cron。 [AIAgent 组合][agent-shape] · [本地会话][local-sessions] · [环境工厂][env] · [存储装配][persistence]
- 实验 `hm-overview`：八个故障点 × 组成，纯点击。

## 02 回合主人 `#loop`（DESIGN 01）

- 回合门面在通用循环前准入跨进程回合租约：TTL 300 秒，执行期间由定时器续租，等待上限 1,800 秒，准入失败返回中断或超时的提前结果；租约丢失有独立原因。 [租约文件][lease-file] · [租约准入][lease] · [回合门面][facade]
- 序章、循环、尾声；调用上限、迭代预算（默认 500，与子代理共享）和一次收尾机会。 [回合阶段][loop] · [迭代预算][iter-budget] · [AIAgent 组合][agent-shape] · [文本收尾][text] · [最终提交][finalizer]
- steer、redirect、interrupt、queue 四条通道；工具执行中 redirect 改走 steer。 [中断与改向][steer] · [请求准备][prep]
- steer 作为独立用户行跟在工具结果后，不拼进已持久化的工具行。 [独立用户行][steer-row]
- 实验 `hm-loop`：十步步进机，第 8 步包含再次请求模型。

## 03 先记账 `#state`（DESIGN 02）

- 工具批执行前先持久化调用块，写入失败以 `session_persistence_failed` 退出，不执行工具，也不发出带这次工具调用的临时助手消息。验证时要区分此消息与更早到达的流式文字。 [执行前持久化][persist-before] · [工具批][tool-round]
- 恢复时：全只读的悬空尾巴丢弃；含副作用调用的整块保留，副作用调用补 `unknown`、只读调用补 `none`。注释记录了 `docker restart` 引发的无限重启循环。 [悬空调用恢复][orphan] · [混合批回归用例][recovery-test]
- 只读白名单 16 个工具，未知、插件与 MCP 工具默认视为可能有副作用。 [只读白名单][no-effect]
- 规范转录与 `api_content` 分开；默认每 profile 一个 SQLite `state.db`，FTS5 与 trigram 搜索。 [发送副本][prompt-calltime] · [装配入口][persistence] · [SQLite 索引][fts] · [兼容接口][shim]
- 实验 `hm-recovery`：批类型 × 崩溃时刻 × 记账顺序。

## 04 工具批 `#tools`（DESIGN 03，含小节 `#environments`）

- 非法调用只对应一条失败结果；按工具声明与实际作用域切段，后面的调用不越过前面的屏障，结果顺序与副作用边界等同串行；解析失败的参数成为屏障。 [工具批][tool-round] · [批次分段][tool-planner]
- 未缩放时单条目标预算 100,000 字符、MCP 50,000、每轮目标预算 200,000、预览 1,500。小上下文按窗口缩减预算；`read_file` 阈值钉为无穷大以免 persist → read → persist 循环。 [阈值][budget] · [按窗口缩放][budget-scale] · [溢写][spill]
- `web_extract`、`web_search`、`browser_*`、`mcp_*` 结果包入大小写不敏感的不可信分隔标记，32 字符以下跳过。 [不可信包裹][untrusted]
- 工具发现与探测缓存（失败时 60 秒内沿用最近成功结果）；Tool Search 默认 `threshold_pct=5`、`listing_max_tokens=4000`；桥接调用仍校验会话工具面和参数。 [工具发现][registry] · [探测缓存][probe] · [默认值][tool-defaults] · [资格与激活][tool-search] · [桥接分发][dispatch]
- 尚未被模型读过的并行工具结果在压力裁剪中留有逐条证据。过大文本保留首尾摘录。 [压力裁剪][unread-prune] · [并行与超长结果的断言][unread-test]
- Footprint Ladder。 [六级阶梯][ladder]
- 六个常规内置选项，另有只能显式绑定的设备后端。设备不可用也不能回退到宿主默认后端。Singularity / Apptainer 迁到插件；Modal、Vercel 快照依赖持久配置，Daytona 停启与文件同步；审批的硬阻断；Docker 出口代理在容器环境配置替代值；Gateway hook 信任边界。 [环境工厂][env] · [执行入口][execute] · [迁移登记][singularity] · [Modal][modal] · [Daytona][daytona] · [Vercel][vercel] · [普通审批之前的约束][approval-floor] · [宿主 hook][exec-security] · [Docker 容器侧替代值][docker-egress]
- 实验 `hm-decision`、`hm-envs`。

## 05 缓存前缀 `#compaction`（DESIGN 04）

- 系统提示字节不变；中途内容走用户消息或工具结果（技能斜杠命令、子目录 AGENTS.md 提示）；改变提示状态的命令推迟到下一会话，`--now` 显式立即生效。 [字节不变][prompt-stable] · [不变量][invariants]
- stable → context → volatile 三层；context 层共享项目文件排在 worktree 相关内容之前。 [三层提示][prompt-tiers]
- `pre_llm_call` 与外部召回追加到当前用户消息；记忆快照在 volatile 层，中途写盘要等重建。 [调用时注入][prompt-calltime]
- 压缩：先剪旧工具结果（不调模型），再选边界、用辅助模型写结构化摘要，在租约或栅栏下提交；网关卫生 85%，ContextCompressor 50%；窗口小于 512,000 时比例至少 75%，再乘扣除输出预留的输入预算。 [压缩流程][compress-flow] · [阈值计算][threshold] · [预检入口][preflight] · [提交逻辑][commit-compaction] · [缓存与压缩设计][cache-doc]
- 连续两次 provider 确认无效触发重复压缩保护；微压缩默认关闭。 [真实用量反馈][real-usage] · [微压缩开关][micro]
- 可选的 `compression.prepare_ahead` 默认关闭。工作副本可提前生成摘要，正式压缩按会话、保留开头的边界、消息结构与耐久 UID 验证候选。仅追加时保留完整新尾部。回退换成不同消息时拒绝旧候选，未持久化消息按内容核对。代价是候选失效时可能耗费一次辅助请求。 [预计算契约][prepare] · [身份核验][prepare-identity] · [追加用例][prepare-append] · [不匹配用例][prepare-rewind]
- 保温请求若遇到压缩换前缀，发送之前会取消，已发送的回执仍计入旧请求用量，但不会把新前缀标成已命中。 [两种时序的回归用例][cache-race]
- 原地压缩与滚动到子段；两种恢复范围的行数保护，默认 20,000（`sessions.max_resume_messages`，0 关闭）。 [原地写入][in-place] · [血缘解析][resume] · [两种恢复范围][resume-scope] · [限制配置][limits]
- 实验 `hm-state`。

## 06 后台学习 `#learning`（DESIGN 05，含小节 `#skills`）

- `memory.nudge_interval` 与 `skills.creation_nudge_interval` 默认 10；记忆按用户回合、技能按迭代计数且要求 `skill_manage` 可用；重置时机不同。 [默认间隔][learning-defaults] · [记忆触发][memory] · [技能计数][prep] · [技能信号][skills-due]
- 收尾派发条件；后台按快照运行，可等本地模型空闲；前台新回合可取消或中断复盘；写入审批只延迟、不静默拒绝。 [收尾派发][review-spawn] · [快照与工作线程][background] · [前台优先][cancel-review] · [写审批][write-gate]
- 技能索引按需披露；插件 hook、middleware、能力声明与哈希复核；进程内代码与 Gateway hook 以宿主权限运行。 [技能索引][skill-index] · [插件指南][plugin-doc] · [能力授权][capability-consent] · [信任边界][exec-security]
- 实验 `hm-learn`（只算技能条件）。

## 07 一权威多窗 `#gateway`（DESIGN 06）

- Classic CLI、Ink TUI、Desktop 是共享网关的会话客户端；一次性 ticket 连接 WebSocket，请求优先交给会话所有者连接。 [共享网关客户端][classic] · [WebSocket 分发][ws] · [兼容回退][fallback]
- `session.create` 的请求 id、`prompt.submit` 的耐久准入回执、`session.detach`、`session.resume`；审批需订阅者具备审批能力并匹配执行世代与 prompt id；逻辑 id 跨物理转录轮换延续；此前留下 UNKNOWN 时准入队列不把后续项当作安全接续。 [创建协议][local-sessions] · [提交与订阅][authority] · [审批响应][approval-response] · [断线条件][orphan-close] · [控制 RPC][controls] · [存储协作][coordination]
- 异常断开触发待处理回收时，多个会话同步到期会逐个结算。目标会话在回收前重新获得观察者，应保持打开。 [关闭队列实现][close-queue] · [逐个回收用例][orphan-sequential] · [重连用例][orphan-reattach]
- 消息平台路由键；多 profile 作用域绑定；回合之外必须显式绑定 profile，否则静默泄漏到默认 profile。 [平台路由键][route] · [作用域绑定][profile] · [凭据作用域][scope] · [显式绑定][profile-bind]
- 实验 `hm-surfaces`；场景卡“多客户端接续”。

## 08 异步回流 `#cron`（DESIGN 07，含小节 `#surfaces`）

- 后台委派立即返回句柄，完成事件进共享完成队列，空闲时作为新回合出现，从不在回合中途插入；无耐久消费者时降级为同步。投递最多 8 次，重放窗口 48 小时，认领 300 秒后可被接管。 [新回合][async-newturn] · [异步委派][async] · [投递限额][delivery-limits]
- cron 在自己的会话里运行；到期、执行、发送分别追踪；一次性任务 120 秒宽限与 rearm；仅 `webhook` 是核心固定目标。平台注册可借助 `cron_deliver_env_var`，无该字段的已注册插件也能识别并走配置的 `home_channel`，如 WeCom 回调。Raft 已注册时也符合识别条件，实际发送还要验证目标和适配器；Webhook 可选镜像。 [独立会话][steer-row] · [Tick][tick] · [宽限默认值][grace] · [Rearm][rearm] · [固定目标][cron-fixed] · [插件识别][cron-platforms] · [Telegram][telegram] · [ntfy][ntfy] · [Raft][raft] · [Webhook 镜像][webhook]
- `delegate_task`：独立子会话，默认派生深度 1、并发 10，看门狗（工具外 450 秒、工具内 1,200 秒）；摘要预算与字符上限；实时控制检查身份链与耐久血缘；重启后在途执行可为 UNKNOWN，显式自动恢复才重新准入。 [子代理构建][delegate] · [派生与并发默认][delegate-defaults] · [监测无进展][delegate-watchdog] · [异步准入][async-admission] · [重启与自动恢复][delegate-restart] · [客户端协议][programmatic] · [MCP 插件目录][mcp] · [Codex 工具桥][codex-mcp]
- 实验 `hm-cron`；场景卡“可选投递镜像”。

## 09 失败与全貌 `#practice`（CLOSING，含小节 `#transports`）

- `FailoverReason`；`rate_limit` 退避后轮换，`upstream_rate_limit` 切备用模型（key 健康），`context_overflow` 去压缩；`ClassifiedError` 带 `retryable`、`should_compress`、`should_rotate_credential`、`should_fallback`。 [失败原因][error-reasons] · [异常分类][error]
- 主 OpenAI 兼容与 Anthropic 客户端的重试归 Hermes，`agent.api_max_retries` 默认 3 次尝试，含首次调用；四种内置 transport 方言，插件可注册更多。 [重试配额][api-retries] · [OpenAI 兼容客户端][openai-retry] · [Anthropic 客户端][anthropic-retry] · [Transport 注册][transport] · [请求阶段][api]
- `codex_app_server` 回合与回退条件。 [回合分派][codex] · [Codex 子进程会话][codex-session] · [回退条件][codex-fallback]
- 实验 `hm-atlas`：四症状的第一条证据；收尾静态图“谁说了算”。

[pyproject]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/pyproject.toml#L5-L18
[version]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/version_info.py#L311-L336
[facade]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_facade.py#L41-L124
[lease]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_facade_lease.py#L341-L465
[loop]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/conversation_loop.py#L1751-L1809
[text]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_final_response.py#L179-L216
[finalizer]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_finalizer.py#L623-L667
[steer]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/interrupt_control.py#L370-L435
[prep]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_iteration_prep.py#L144-L181
[transport]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/transports/__init__.py#L18-L54
[api]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_api_call.py#L46-L160
[error]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/error_classifier.py
[codex]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/conversation_loop.py#L1620-L1647
[codex-session]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/transports/codex_app_server_session.py#L208-L254
[registry]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/registry.py#L127-L150
[probe]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/registry.py#L422-L491
[tool-defaults]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/config_defaults.py#L1928-L1956
[tool-search]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/deferral.py#L448-L519
[dispatch]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/calls.py#L154-L238
[ladder]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/AGENTS.md#L58-L60
[tool-round]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_tool_round.py#L50-L237
[env]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/backends.py#L281-L345
[execute]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/environment.py#L685-L721
[singularity]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/left_core_migration/rows.py#L199-L205
[modal]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/modal.py#L408-L435
[daytona]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/daytona.py
[vercel]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/vercel_sandbox.py#L359-L383
[persistence]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence_assembly.py#L202-L258
[fts]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/sqlite/_schema_ddl.py#L897-L921
[shim]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_state.py#L1-L10
[commit-compaction]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/conversation_compression.py#L3481-L3618
[in-place]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/sqlite/conversation/_store/messages.py#L854-L897
[resume]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/sqlite/conversation/_store/messages.py#L1431-L1470
[resume-scope]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/sqlite/conversation/_store/messages.py#L1727-L1750
[limits]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/storage_limits.py#L1-L24
[learning-defaults]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/agent_init.py#L1120-L1198
[memory]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_context.py#L842-L850
[skills-due]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/review_signals.py#L33-L51
[background]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/run_agent.py#L793-L868
[cancel-review]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/background_review.py#L195-L245
[write-gate]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/approval/write_approval.py#L193-L220
[skill-index]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/prompt_builder.py#L1245-L1286
[plugin-doc]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/plugins_context.py#L835-L854
[threshold]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/context_compressor.py#L2635-L2686
[preflight]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_preflight_gate.py#L20-L102
[cache-doc]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/conversation_compression.py#L3902-L3932
[micro]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_finalizer.py#L304-L347
[classic]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/gateway_session_store.py#L1-L30
[ws]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tui_gateway/ws.py#L417-L446
[fallback]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tui_gateway/ws_legacy_fallback.py
[local-sessions]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_controls.py#L564-L627
[authority]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_authority.py#L976-L1072
[controls]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_controls.py#L872-L1153
[coordination]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/sqlite/authority/coordination.py#L195-L314
[route]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session.py#L752-L824
[profile]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/run.py#L1660-L1713
[scope]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/AGENTS.md#L153-L181
[async]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/background.py#L327-L381
[tick]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/cron/scheduler_tick.py#L33-L93
[rearm]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/cron/jobs.py#L2267-L2324
[cron-fixed]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/cron/scheduler_delivery.py#L29-L38
[cron-platforms]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/cron/scheduler_delivery.py#L413-L434
[telegram]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/plugins/platforms/telegram/adapter.py#L6654-L6661
[ntfy]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/plugins/platforms/ntfy/adapter.py#L369
[raft]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/plugins/platforms/raft/adapter.py#L561-L583
[webhook]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/platforms/webhook.py#L1144-L1185
[delegate]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/delegate_task_tool.py
[programmatic]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_facade.py#L41-L82
[mcp]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/plugin-catalog/mcp-serve.yaml#L1-L15
[codex-mcp]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/transports/hermes_tools_mcp_server.py
[api-retries]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/agent_init.py#L1248-L1259
[openai-retry]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/agent_runtime_helpers.py#L1557-L1570
[codex-fallback]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_recovery.py#L1763-L1786
[tool-planner]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/tool_dispatch_helpers.py#L185-L261
[exec-security]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/hooks.py#L66-L126
[docker-egress]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/terminal_backends/docker_egress.py#L89-L109
[capability-consent]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/hermes_cli/plugin_capabilities.py#L164-L246
[orphan-close]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_authority.py#L502-L533
[approval-response]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_authority.py#L1447-L1466
[delivery-limits]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/persistence/authority/coordination.py#L79-L84
[delegate-defaults]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/config.py#L19-L30
[delegate-watchdog]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/background.py#L1154-L1204
[async-admission]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/batch.py#L478-L526
[delegate-restart]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/auto_resume.py#L1-L38
[invariants]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/AGENTS.md#L10-L25
[profile-bind]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/AGENTS.md#L125-L130
[agent-shape]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/AGENTS.md#L5-L19
[iter-budget]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/AGENTS.md#L22-L35
[prompt-stable]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/AGENTS.md#L57-L63
[steer-row]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/AGENTS.md#L64-L68
[compress-flow]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/AGENTS.md#L81-L91
[lease-file]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_facade_lease.py#L1-L30
[persist-before]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_tool_round.py#L139-L180
[orphan]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/replay_cleanup.py#L74-L148
[no-effect]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/results.py#L1123-L1135
[budget]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/results.py#L52-L65
[spill]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/results.py#L982-L1024
[untrusted]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/tool_dispatch_helpers.py#L439-L482
[prompt-tiers]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/system_prompt.py#L780-L837
[prompt-calltime]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_context.py#L1520-L1595
[async-newturn]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/subagents/background.py#L1-L17
[error-reasons]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/error_classifier.py#L37-L98
[budget-scale]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tools/results.py#L125-L158
[recovery-test]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/agent/test_replay_cleanup.py#L41-L68
[unread-test]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/agent/test_pending_tool_round_unread.py#L81-L128
[prepare]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/prepared_compaction.py#L1-L40
[prepare-identity]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/prepared_compaction.py#L176-L199
[prepare-append]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/agent/test_prepared_compaction.py#L220-L235
[prepare-rewind]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/agent/test_prepared_compaction.py#L332-L354
[orphan-sequential]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/gateway/test_orphan_close_backlog.py#L63-L93
[orphan-reattach]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/gateway/test_orphan_close_backlog.py#L174-L187
[anthropic-retry]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/anthropic_adapter.py#L457-L469
[review-spawn]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/turn_finalizer.py#L623-L648
[approval-floor]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/approval/gate.py#L1455-L1496
[unread-prune]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/context_compressor_prune.py#L372-L451
[cache-race]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/tests/agent/prompt_cache_lifecycle/test_warmer_races.py#L104-L129
[close-queue]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/gateway/session_viewer_close.py#L292-L337
[grace]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/cron/jobs.py#L109-L117
[real-usage]: https://github.com/NousResearch/hermes-agent/blob/56b897886c4709c56b915c6e8b3bf90654052fca/agent/context_compressor.py#L2779-L2824

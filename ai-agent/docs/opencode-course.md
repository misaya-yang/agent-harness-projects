# OpenCode 是怎么设计的

核查日期为 2026-12-11（纽约）。源码为 `anomalyco/opencode` 的 `dev` 提交 `63b3fa093b022cc16b9ed0d528ee56633c84e0fd`（页面短 SHA `63b3fa093b02`），上游提交时间 2026-12-11 17:16:26（UTC−06:00）。以 2026-11-21 的首版课程快照为对照，核查以本地两个提交树、当前实现和测试断言为依据，未运行上游项目。课程沿 TypeScript Core、服务及客户端主链路讲解。同仓的 Rust AI SDK 是独立实现，其 SDK 功能不作为这条会话路径的证据。[固定提交][rev] · [TypeScript Step][step] · [Rust SDK][rustai]

课程结构：一张全局图、六个设计押注、一个收束章，共 8 章、11 个实验。贯穿全课的原则是“先写进数据库，再去执行”。

| 章 | id | 心法 | 实验 |
|---|---|---|---|
| 01 全局图 | `overview` | 先写进数据库，再去执行 | `oc-overview` |
| 02 收件箱 | `loop` | 一切输入都走收件箱，只在边界交付 | `oc-inbox`、`oc-loop` |
| 03 服务与投影 | `server`（含 `#projection`） | 会话在服务端，重连查询当前状态 | `oc-surfaces`、`oc-projection` |
| 04 工具快照 | `tools`（含 `#extensions`） | 模型看到的是这一步的工具快照 | `oc-tools` |
| 05 审批 | `permission` | 配置 deny 先于一切，拒绝也分两种 | `oc-permission` |
| 06 上下文 | `system`（含 `#compaction`、`#models`） | 基线不动，变化追加，压缩只是书签 | `oc-system`、`oc-models` |
| 07 子代理 | `subagent` | 子代理也是会话，结果走父收件箱 | `oc-subagent` |
| 08 失败与全貌 | `practice`（含 `#governance`） | 恢复靠数据库，不重复靠幂等 | `oc-atlas` |

## 01 全局图

最小 agent 循环（一个进程、一个 while 循环、一个 messages 数组）在七处会坏：新输入何时生效、换界面或断线、工具与模型差异、副作用审批、长历史与换模型、分身并行、进程被杀。OpenCode 分四层：客户端（TUI、Web、`opencode run`、ACP、桌面）、服务（HTTP API 与 `/api/event` SSE）、每个会话的 Core（收件箱、Runner、上下文、工具快照、审批、后台 Job）、`@opencode/ai` 统一模型事件；SQLite 贯穿其中，每个持久事件的序号和投影在同一事务提交。本章只引入 Session、Inbox、Step 三个词。

写前原则的四处落地：输入先写进收件箱；执行 claim 与开始事件同事务；子代理待发报告与结算同事务；指令更新的渲染文本冻结进持久事件。[受理][admission] · [执行 claim][claim] · [事务][busdefault] · [待发报告][outbox] · [指令更新][instrcommit]

**实验**　`oc-overview`：点故障点，点亮负责的部分，并给出对应章节。

## 02 收件箱（`loop`）

`POST /api/session/:sessionID/prompt` 只受理：写入 `session_inbox`、发布 `session.inbox.enqueued`、唤醒执行后立即返回。交付在 Runner 的安全边界发生，同一事务删除收件箱行并写入消息（`session.inbox.delivered`）。收件箱条目有四种：用户、synthetic（如子代理报告）、手动压缩、move；交付方式 `steer`（默认，Step 之间成批）与 `queue`（空闲边界逐条）。控制项先于输入；同一批 steer 里夹着压缩时，压缩前移，使插话原文落在检查点之后；压缩不越过 move。同一 Session、类型与输入 ID 的重试复用首次受理；`resume: false` 只受理。`/interrupt` 带 `resume=true` 时继续 steer 与排头控制项，queue 原地不动。[Prompt 路由][route] · [受理][admission] · [条目与交付方式][schemainbox] · [受理与交付投影][inbox] · [成批交付与压缩前移][steers] · [Runner][runner] · [中断][interrupt]

Step 等本地工具结算才结束；需要回注结果时 Runner 续跑，空闲边界再查收件箱、控制项和 idle hook。[流与本地工具][step] · [续跑记录][continue] · [Step 结算][outcome] · [空闲边界][idle]

**实验**　`oc-inbox`：往收件箱放插话、排队、子代理报告、手动压缩，走到 Step 边界或空闲边界。`oc-loop`：主循环步进机。

## 03 服务与投影（`server`，`#projection`）

TUI 默认连接托管本地服务；`--server` 指向已有服务；`opencode serve` 独立服务；`opencode run`、ACP、桌面都是客户端。`/api/event` 首帧 `server.connected`，每 15 秒心跳。持久事件与投影同一事务提交，文本 delta 与审批 asked/replied 是瞬态事件。查询正在生成的消息时，当前进程会把累计的文本叠加到开放片段上。原进程退出后，这份内存状态消失，已提交的文本终态仍可查询。事件正文留存默认关闭，打开后实验日志可按序号补读持久事件。[连接解析][connection] · [serve][serve] · [事件协议][eventroute] · [SSE][eventhandler] · [事件定义][eventschema] · [投影][projector] · [事务与留存][bus] · [服务配置][eventoption] · [实验日志][log] · [非交互][headless] · [ACP][acp] · [消息叠加][livetextstore] · [进行中读取测试][livetexttest]

**实验**　`oc-surfaces` 表面接线板；`oc-projection` 对照同进程重连、文本终态前重启、文本终态后重启。

## 04 工具快照（`tools`，`#extensions`）

每个 Step 前截取工具快照。编辑工具由模型 ID 和上游模型 ID 的字符串规则选定，匹配 GPT 名称并排除含 oss 与 gpt-4 的名称时给 `patch`，其余给 `edit`、`write`，三者共用 `edit` 权限。只有能确认整类 action 对任何资源都为 deny，才从快照移除。全域 deny 后跟局部 deny 仍隐藏，局部 allow 或 ask 保留可达性。Code Mode 把默认工具收进 `execute` 目录，全量 Code Mode 隐藏 `glob`、`grep` 和 `webfetch`。整类禁止 `execute` 时，其他仍合格的工具可直接公布。路径级规则在调用收到具体资源时裁决。[模型策略][toolpolicy] · [快照][tools] · [整类禁用][disabled] · [Code Mode][codemode] · [快照输入][context] · [规则测试][denytest]

扩展：指令与技能改模型读到的内容，插件、MCP 与钩子改宿主执行的内容；Runner 每个 Step 准备时等待插件激活。[MCP][mcp] · [插件约定][plugins] · [技能准备][promptprep] · [请求 hook][request] · [每步准备][prepare]

**实验**　`oc-tools` 工具装配流水线。

## 05 审批（`permission`）

规则 `{action, resource, effect}` 按 Agent、Session 合并，对每个资源取最后匹配，默认 ask。配置 deny 立即整次拒绝。托管策略可再要求拒绝或人工审核，也可禁止保存并忽略已有项目批准；随后按项目保存的 allow、`permission.evaluate` 钩子和无人值守规则裁决。必需人工审核的请求在无人值守时拒绝。仍为 ask 时发出 `permission.asked`，工具等待进程内 Deferred。`once` 放行本次，`always` 需要可保存资源，重评待批时跳过强制人工审批。`reject` 同时拒绝同 Session、同来源消息的一批，带反馈的拒绝给模型工具失败，无反馈会停下当前执行。权限服务关闭时拒绝所有待批项。[末条匹配][permission] · [裁决顺序][evaluate] · [托管策略][managedpolicy] · [禁存测试][permissiontest] · [无人值守][unattended] · [Deferred][assert] · [回复][reply] · [关闭][permclose] · [接口][permissionapi] · [Shell 检查][shell]

**实验**　`oc-permission` 审批裁决矩阵。

## 06 上下文（`system`，`#compaction`，`#models`）

请求分四段：基础 system（agent 自带或内置文本，shell/write/edit 指导随工具公布）、指令基线（按共享程度排列，包括 Code Mode 目录、Code Mode 子代理指令、MCP、引用、技能、machines、发现的规则、内置来源、工作目录、环境密钥说明、会话条目与当前 agent 指令）、历史、工具快照。指令变化发出持久更新事件，冻结渲染文本，作为系统通知出现在历史中；压缩完成时推进指令 epoch。[指令来源与顺序][context] · [基础 System][system] · [baseTranscript][transcript] · [冻结文本][instrcommit] · [epoch][epoch]

压缩：手动（控制项，默认 steer）、自动（按估计与窗口预留）、overflow 恢复（关闭 auto 时一并关闭）。压缩不删原文，只是消息流里的标记；原生窗口在 Provider ID 与模型 ID 都相同、可解码且两边都已知的凭据 ID 匹配时重放；旧记录或无法确定凭据的情况保留兼容。否则回退更早的可用标记。[控制路由][compactroute] · [压缩分支][compaction] · [窗口预留][ceiling] · [原生窗口身份][nativecheck] · [历史边界][history] · [凭据轮换测试][credentialtest]

Runner 选择模型、variant 与路由，经 TypeScript `@opencode/ai` 的 `AI.Service.stream` 读统一事件。Provider WebSocket 的会话池在 AI SDK 内，默认建立连接失败后保持 HTTP，关闭池中的会话才清除回退状态。实验性 context usage 聚合活跃 epoch 中按步的供应商实测输入、缓存统计和分组估算。切换模型后，核对采用的压缩标记，再比较已测输入和缓存读入。分组估算可能和实测总量不同。[模型选择][model] · [AI][ai] · [可选传输][transport] · [WebSocket][ws] · [上下文用量契约][usageapi] · [估算分桶测试][usagetest]

**实验**　`oc-system` System 拼装台；`oc-models` 模型请求交换台。

## 07 子代理（`subagent`）

派生前检查深度（默认上限 1，`experimental.subagent_depth`）、agent 模式、以 agent ID 为资源的 `subagent` 权限。复用的子 Session 必须属于调用者；新子会话继承位置与显式会话权限；模型优先级为显式覆盖、子 agent、父模型。任务写进子收件箱交给后台 Job，工具立即返回 child ID。结算与待发报告同事务提交；报告以 synthetic、steer、稳定通知 ID 写进父收件箱；父有待提交 revert 时暂不唤醒。[深度][depth] · [检查与派生][subagent] · [受理与 Job][childjob] · [继承][inherit] · [报告交付][report] · [待发报告][outbox] · [通知 ID][reportack]

**实验**　`oc-subagent` 子代理派生实验台。

## 08 失败与全貌（`practice`，`#governance`）

执行 claim 与开始事件同事务写入，终态释放，关机中断保留。托管服务确认旧进程死亡后才扫描未释放的 claim，恢复前持久计数，默认超过每轮 10 次写失败终态。普通遗留工具调用结算为中断。全量 Code Mode 则用兼容快照恢复原运行 ID，后续可接回已有工具；用户取消、快照缺失或构建不兼容时中断并清理。已知的后台 shell 可重新挂接。可恢复运行的测试断言实际工具只启动一次、重启后重新等待、最终只送一条报告；缺快照与跨构建测试断言中断，并检查遗留资源清理。整体仍是至少一次恢复，外部提交需自有幂等键和业务回执。[执行 claim][claim] · [关机][shutdown] · [托管恢复与计数][restartnotice] · [清理遗留调用][settle] · [恢复运行][recovercode] · [后台 shell 接回][recovershell] · [接回与单份通知测试][resumetest] · [快照缺失测试][missingtest] · [跨构建测试][buildtest]

资源治理：`agent.steps` 最后一步追加收尾提示，原样保留工具定义，且不设置 `toolChoice: none`。普通工具由本地执行器拒绝，结构化子代理的专用结果工具例外。Provider 重试发布 `session.retry.scheduled`；最近三条用户或助手消息均为以 length 结束的助手消息时报输出上限错误；工具文本超过默认 2,000 行或 50 KiB 时截断并留存文件。[Step 预算][budget] · [最终 Step][finalstep] · [步数上限测试][finalsteptest] · [重试][retry] · [输出上限][output] · [工具输出][tooloutput]

排查时记下 Session 与输入 ID，核对受理、交付、Step 终态、待批请求、重试时间。模型是否真的收到消息，还需核对交付后组装的请求。流式文字缺失时先确认原服务进程是否还在，再查已提交的文本终态。怀疑工具在重启后重复执行时，串起执行 claim、脚本运行 ID、工具业务 ID 和回执。[收件箱 API][inboxapi] · [权限 API][permissionapi]

**实验**　`oc-atlas` 症状定位器。章末静态图“这个问题谁说了算”，随后是课程完成小结、速查术语与 source-notes。

[rev]: https://github.com/anomalyco/opencode/commit/63b3fa093b022cc16b9ed0d528ee56633c84e0fd
[route]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L383-L415
[admission]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/session.ts#L173-L211
[inbox]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/projector.ts#L1095-L1140
[runner]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L89-L245
[step]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/step.ts#L129-L223
[projector]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/projector.ts#L1086-L1140
[continue]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/publish-stream-event.ts#L629-L648
[outcome]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/step.ts#L391-L436
[idle]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L198-L234
[connection]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/cli/src/services/server-connection.ts#L27-L65
[serve]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/cli/src/commands/handlers/serve.ts
[headless]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/cli/src/run/noninteractive.ts#L68-L240
[acp]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/cli/src/acp/turn.ts
[eventroute]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/event.ts#L67-L81
[eventhandler]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/server/src/handlers/event.ts
[bus]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/bus.ts#L310-L459
[eventschema]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/schema/src/session-event.ts#L333-L441
[log]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L778-L800
[context]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/context.ts#L177-L269
[tools]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool.ts#L619-L696
[disabled]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission/policy.ts#L150-L196
[toolpolicy]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool/model-policy.ts
[mcp]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool/mcp.ts#L72-L125
[request]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/model-request.ts#L459-L675
[permission]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission/policy.ts#L105-L145
[assert]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission.ts#L329-L378
[reply]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission.ts#L392-L453
[permissionapi]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/permission.ts#L118-L164
[shell]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/shell/permissions.ts
[system]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/system-prompt.ts
[transcript]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/model-request.ts#L115-L145
[compactroute]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L513-L528
[compaction]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/compaction.ts#L307-L348
[ceiling]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/compaction.ts#L1229-L1264
[history]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/history.ts#L235-L361
[depth]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/subagent-depth.ts
[subagent]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool/plugin/subagent.ts#L72-L164
[childjob]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool/plugin/subagent.ts#L165-L201
[report]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution/subagent-report.ts#L73-L149
[model]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/model.ts#L96-L144
[ai]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/ai/README.md
[transport]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/model-request.ts#L573-L641
[ws]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/ai/src/route/transport/websocket-pool.ts#L339-L371
[plugins]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/AGENTS.md#plugin-loading
[promptprep]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/prompt.ts#L34-L90
[budget]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L309-L375
[retry]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/retry.ts
[output]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L448-L482
[tooloutput]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/tool-output.ts#L13-L115
[inboxapi]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L664-L706
[inherit]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session.ts#L326-L354
[settle]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L518-L558
[eventoption]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/server/src/routes.ts#L195-L204
[nativecheck]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/history.ts#L29-L92
[outbox]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution/subagent-report.ts#L170-L228
[reportack]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/subagent-completion.ts#L66-L95
[schemainbox]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/schema/src/session-inbox.ts#L11-L60
[steers]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/inbox.ts#L516-L535
[claim]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution.ts#L84-L91
[shutdown]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution.ts#L170-L192
[restartnotice]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution/restart.ts#L48-L164
[interrupt]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L802-L824
[instrcommit]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/instruction-state.ts#L38-L58
[epoch]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/instruction-state.ts#L128-L144
[prepare]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/llm.ts#L248-L275
[codemode]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/codemode/README.md#L1-L11
[evaluate]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission.ts#L248-L300
[unattended]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission.ts#L68-L74
[permclose]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/permission.ts#L195-L220
[finalstep]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/runner/step.ts#L129-L140
[busdefault]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/bus.ts#L305-L459

[rustai]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/ai-rs/README.md#L1-L7
[livetextstore]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/store.ts#L200-L213
[livetexttest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/session-runner.test.ts#L8527-L8570
[denytest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/permission.test.ts#L195-L244
[managedpolicy]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/managed-policy.ts#L53-L107
[permissiontest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/permission.test.ts#L1498-L1530
[usageapi]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/protocol/src/groups/session.ts#L577-L603
[usagetest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/session-context-usage.test.ts#L221-L259
[recovercode]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution/restart.ts#L568-L633
[recovershell]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/src/session/execution/restart.ts#L830-L856
[resumetest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/durable-tool-restart.test.ts#L1019-L1054
[missingtest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/durable-tool-restart.test.ts#L1232-L1271
[buildtest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/durable-tool-restart.test.ts#L1405-L1429
[credentialtest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/session-native.test.ts#L344-L365
[finalsteptest]: https://github.com/anomalyco/opencode/blob/63b3fa093b022cc16b9ed0d528ee56633c84e0fd/packages/core/test/session-runner.test.ts#L6604-L6640

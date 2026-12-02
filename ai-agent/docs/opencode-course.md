# OpenCode 是怎么设计的

源码坐标为 `anomalyco/opencode` 的 `dev` 提交 `73a0eae88de47f10068a0f9dc7a743638fa3d830`（页面短 sha `73a0eae88de4`），提交日期为 2026-11-21（上游提交时区），该提交未绑定发行标签。课程讲解该开发快照的会话主链路，版本化接口以固定提交的源码为准。[固定提交][rev]

课程结构：一张全局图、六个设计押注、一个收束章，共 8 章、11 个实验。贯穿全课的原则是“先写进数据库，再去执行”。

| 章 | id | 心法 | 实验 |
|---|---|---|---|
| 01 全局图 | `overview` | 先写进数据库，再去执行 | `oc-overview` |
| 02 收件箱 | `loop` | 一切输入都走收件箱，只在边界交付 | `oc-inbox`、`oc-loop` |
| 03 服务与投影 | `server`（含 `#projection`） | 会话在服务端，界面只读投影 | `oc-surfaces`、`oc-projection` |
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

TUI 默认连接托管本地服务；`--server` 指向已有服务；`opencode serve` 独立服务；`opencode run`、ACP、桌面都是客户端。`/api/event` 首帧 `server.connected`，每 15 秒心跳。持久事件（受理、交付、`session.text.ended`、Step 结算等）与投影同一事务提交；文本 delta 与审批 asked/replied 是瞬态事件。重连以投影为准；事件正文留存由 `events.persist` 决定，默认关闭，开启后可经实验性日志按序号补读。[连接解析][connection] · [serve][serve] · [事件协议][eventroute] · [SSE][eventhandler] · [事件定义][eventschema] · [投影][projector] · [事务与留存][bus] · [服务配置][eventoption] · [实验日志][log] · [非交互][headless] · [ACP][acp]

**实验**　`oc-surfaces` 表面接线板；`oc-projection` 事件 → 状态投影台。

## 04 工具快照（`tools`，`#extensions`）

每个 Step 前截取工具快照：模型策略（GPT-5 以后的 GPT 系、不含 oss 与 gpt-4，用 `patch`，隐藏 `edit`/`write`；三者共用 `edit` 权限；未开搜索隐藏 `websearch`）；整类禁用（最后匹配规则为 resource `*` 的 deny 即移除）；Code Mode 把默认工具收进 `execute` 目录，全量 Code Mode 隐藏 `glob`/`grep`/`webfetch`；`execute` 被整体禁止时这些工具改为直接公布。路径级规则留到调用现场由工具断言。[模型策略][toolpolicy] · [快照][tools] · [整类禁用][disabled] · [Code Mode][codemode] · [快照输入][context]

扩展：指令与技能改模型读到的内容，插件、MCP 与钩子改宿主执行的内容；Runner 每个 Step 准备时等待插件激活。[MCP][mcp] · [插件约定][plugins] · [技能准备][promptprep] · [请求 hook][request] · [每步准备][prepare]

**实验**　`oc-tools` 工具装配流水线。

## 05 审批（`permission`）

规则 `{action, resource, effect}`；Agent → Session 合并，逐资源末条匹配，缺省 ask。任一资源命中配置 deny 即整次拒绝，保存的批准不读；否则加入项目保存的 allow，经 `permission.evaluate` 钩子，必要时套用无人值守规则（不放行即拒绝）。仍为 ask 时工具挂在进程内 Deferred 上并发 `permission.asked`。`once` 放行本次；`always` 仅在请求带可保存资源时写规则并重评待批项；`reject` 拒绝同 Session、同来源消息的一批。带反馈的拒绝成为模型可见的工具失败，作用于整批；无反馈的拒绝叫停这一步。权限服务关闭时拒绝所有待批项。[末条匹配][permission] · [裁决顺序][evaluate] · [无人值守][unattended] · [Deferred][assert] · [回复][reply] · [关闭][permclose] · [接口][permissionapi] · [Shell 检查][shell]

**实验**　`oc-permission` 审批裁决矩阵。

## 06 上下文（`system`，`#compaction`，`#models`）

请求分四段：基础 system（agent 自带或内置文本，shell/write/edit 指导随工具公布）、指令基线（按共享程度从高到低：Code Mode 目录、MCP、引用、技能、machines、发现的规则、内置来源、会话条目）、历史、工具快照。指令变化发出持久更新事件，冻结渲染文本，作为系统通知出现在历史中；压缩完成时推进指令 epoch。[指令来源与顺序][context] · [基础 System][system] · [baseTranscript][transcript] · [冻结文本][instrcommit] · [epoch][epoch]

压缩：手动（控制项，默认 steer）、自动（按估计与窗口预留）、overflow 恢复（关闭 auto 时一并关闭）。压缩不删原文，只是消息流里的标记；原生窗口仅在 Provider ID 与模型 ID 都相同且可解码时重放，否则退回更早的可用标记。[控制路由][compactroute] · [压缩分支][compaction] · [窗口预留][ceiling] · [原生窗口身份][nativecheck] · [历史边界][history]

模型：Runner 选择模型、variant 与路由，经 `@opencode/ai` 的 `LLMClient.stream` 读统一事件；会话 WebSocket 建连失败后固定回退 HTTP，与客户端 SSE 无关。[模型选择][model] · [AI][ai] · [可选传输][transport] · [WebSocket][ws]

**实验**　`oc-system` System 拼装台；`oc-models` 模型请求交换台。

## 07 子代理（`subagent`）

派生前检查深度（默认上限 1，`experimental.subagent_depth`）、agent 模式、以 agent ID 为资源的 `subagent` 权限。复用的子 Session 必须属于调用者；新子会话继承位置与显式会话权限；模型优先级为显式覆盖、子 agent、父模型。任务写进子收件箱交给后台 Job，工具立即返回 child ID。结算与待发报告同事务提交；报告以 synthetic、steer、稳定通知 ID 写进父收件箱；父有待提交 revert 时暂不唤醒。[深度][depth] · [检查与派生][subagent] · [受理与 Job][childjob] · [继承][inherit] · [报告交付][report] · [待发报告][outbox] · [通知 ID][reportack]

**实验**　`oc-subagent` 子代理派生实验台。

## 08 失败与全貌（`practice`，`#governance`）

执行 claim 与开始事件同事务写入，只有终态释放，优雅关机中断保留它。托管服务启动时扫描未释放的 claim，先持久累加恢复次数，超过上限（默认每轮 10 次）写失败终态；恢复时追加重启通知，残留工具调用结算为中断并带是否已执行的标记，后台任务各自收到重启说明。恢复是至少一次的，外部副作用靠工具幂等。[执行 claim][claim] · [关机][shutdown] · [恢复与通知][restartnotice] · [清理遗留调用][settle]

资源治理：`agent.steps` 达到时追加收尾提示、`toolChoice: none`，保留工具定义以维护缓存，执行器拒绝该步工具；Provider 重试发布 `session.retry.scheduled`；最近三条用户或助手消息均为以 length 结束的助手消息时报输出上限错误；工具文本超过默认 2,000 行或 50 KiB 时截断并留存文件。[Step 预算][budget] · [最终 Step][finalstep] · [重试][retry] · [输出上限][output] · [工具输出][tooloutput]

排查：记下 Session ID 与输入 ID，读收件箱确认受理与交付，再核对 Step 事件与终态、待批请求、重试时间；重连后文字缺失查文本终态投影。[收件箱 API][inboxapi] · [权限 API][permissionapi]

**实验**　`oc-atlas` 症状定位器。章末静态图“这个问题谁说了算”，随后是课程完成小结、速查术语与 source-notes。

[rev]: https://github.com/anomalyco/opencode/commit/73a0eae88de47f10068a0f9dc7a743638fa3d830
[route]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/session.ts#L342-L362
[admission]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/session.ts#L153-L192
[inbox]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/inbox.ts#L299-L366
[runner]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L63-L225
[step]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/step.ts#L119-L213
[projector]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/projector.ts#L1011-L1056
[continue]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/publish-llm-event.ts#L611-L625
[outcome]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/step.ts#L293-L335
[idle]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L174-L224
[connection]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/cli/src/services/server-connection.ts#L27-L65
[serve]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/cli/src/commands/handlers/serve.ts
[headless]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/cli/src/run/noninteractive.ts#L68-L239
[acp]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/cli/src/acp/turn.ts
[eventroute]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/event.ts#L59-L73
[eventhandler]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/server/src/handlers/event.ts
[bus]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/bus.ts#L295-L445
[eventschema]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/schema/src/session-event.ts#L333-L440
[log]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/session.ts#L658-L677
[context]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/context.ts#L148-L225
[tools]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool.ts#L313-L420
[disabled]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool.ts#L497-L503
[toolpolicy]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool/model-policy.ts
[mcp]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool/mcp.ts#L43-L83
[request]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/model-request.ts#L276-L477
[permission]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L102-L238
[assert]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L257-L316
[reply]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L334-L395
[permissionapi]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/permission.ts#L114-L160
[shell]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/shell/permissions.ts
[system]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/system-prompt.ts
[transcript]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/model-request.ts#L111-L140
[compactroute]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/session.ts#L444-L459
[compaction]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/compaction.ts#L298-L337
[ceiling]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/compaction.ts#L1120-L1174
[history]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/history.ts#L188-L307
[depth]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/subagent-depth.ts
[subagent]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool/plugin/subagent.ts#L101-L186
[childjob]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool/plugin/subagent.ts#L187-L223
[report]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/execution/subagent-report.ts#L72-L130
[model]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/model.ts#L88-L127
[ai]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/ai/README.md
[transport]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/model-request.ts#L412-L442
[ws]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/model-transport.ts#L295-L363
[plugins]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/AGENTS.md#plugin-loading
[promptprep]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/prompt.ts#L34-L90
[budget]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L237-L283
[retry]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/retry.ts
[output]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L329-L386
[tooloutput]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/tool-output.ts#L13-L106
[inboxapi]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/session.ts#L545-L584
[inherit]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session.ts#L296-L322
[settle]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L390-L443
[eventoption]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/server/src/routes.ts#L145-L149
[nativecheck]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/history.ts#L40-L53
[outbox]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/execution/subagent-report.ts#L146-L199
[reportack]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/subagent-completion.ts#L57-L86
[schemainbox]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/schema/src/session-inbox.ts#L11-L56
[steers]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/inbox.ts#L560-L625
[claim]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/execution.ts#L78-L85
[shutdown]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/execution.ts#L155-L177
[restartnotice]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/execution/restart.ts#L30-L140
[interrupt]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/protocol/src/groups/session.ts#L679-L697
[instrcommit]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/instruction-state.ts#L38-L58
[epoch]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/instruction-state.ts#L126-L142
[prepare]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/llm.ts#L227-L236
[codemode]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/codemode/README.md#L1-L11
[evaluate]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L186-L238
[unattended]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L58-L64
[permclose]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/permission.ts#L161-L175
[finalstep]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/session/runner/step.ts#L119-L126
[busdefault]: https://github.com/anomalyco/opencode/blob/73a0eae88de47f10068a0f9dc7a743638fa3d830/packages/core/src/bus.ts#L290-L445

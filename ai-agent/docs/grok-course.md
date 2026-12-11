# Grok Build 课程核对笔记

## 版本与来源

2026-11-21 对照本地检出和 `git ls-remote --symref origin HEAD refs/heads/main`。xAI 公开同步仓 `xai-org/grok-build` 的远端 `main` 与本地浅克隆均为 `2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8`，提交时间为 2026-09-29 16:57:09 UTC，提交主题为 “Synced from monorepo”。README 说明这是 SpaceXAI monorepo 中 Rust CLI/TUI 及运行时的定期公开导出。第一方代码采用 Apache-2.0，第三方和 vendored 代码沿用各自许可。下文的本地相对路径均从公开仓根目录出发。 [公开提交][commit] · [随仓说明][readme]

2026-12-11 静态复核同一公开提交的工具派发和子代理完成路径，对照源码及已有测试的断言。交互演示反映判定和执行边界，未运行上游测试。 [公开提交][commit]

| 字段 | 该快照的值 | 证据 |
| --- | --- | --- |
| 公开 Git commit | `2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8` | [公开提交][commit] |
| monorepo 来源戳 | `559751fdcec02d413e4c57c8832ab275e4f44980` | [SOURCE_REV][rev] |
| Rust crate 清单 | `xai-grok-pager` 与 `xai-grok-pager-bin` 均为 `1.0.45` | [Pager 清单][pager] · [二进制包清单][bin] |
| npm 清单 | `@xai-official/grok@0.1.220-alpha.4` | [npm 清单][npm] |

清单值只描述这次源码同步里的打包元数据。课程所称「默认」指相应源码配置回退值。实际会话还受入口、环境、配置、远端设置和 feature gate 影响。远端服务端细节只按公开客户端协议与可观察行为讲解。

## 课程结构

2026-12 按“全局图 → 六个设计押注 → 失败与全貌”重写，共 8 章、11 个实验。旧版 12 个章节 id 全部保留：`protocol` 是第 02 章里的小节，`extensions` 在第 03 章，`context` 在第 06 章，`surfaces` 在第 07 章。

| 章 | id | 心法 | 实验 |
| --- | --- | --- | --- |
| 01 全局图 | `architecture` | 一份状态一个写者，一个完成一个出处 | `grok-overview`（最小循环的七个故障点 × Grok 结构） |
| 02 会话裁决 | `turn`（含 `protocol`） | 模型说完不算数，终态由会话裁决 | `grok-turn`、`grok-events` |
| 03 工具批次 | `tools`（含 `extensions`） | 准备串行，执行并行 | `grok-batch`（一批三个调用，第二个的结局可选）、`grok-extensions` |
| 04 副作用证据 | `workspace` | “成功”要问是谁的事实 | `grok-workspace` |
| 05 两道门 | `safety` | 审批管这一次，沙箱管这个进程 | `grok-safety` |
| 06 可恢复会话 | `sessions`（含 `context`） | 日志只追加，失败分三态 | `grok-session`、`grok-context` |
| 07 子代理与承载 | `agents`（含 `surfaces`） | 协作越多，越要守住单写者 | `grok-wake`（七条件唤醒闸门）、`grok-surfaces` |
| 08 失败与全貌 | `practice` | 先问谁能修，再动手恢复 | 静态图“谁说了算” |

旧版的 `grok-architecture`（责任探针）和 `grok-tools`（工具闸门）两个实验已删除，分别由全局图和工具批次实验取代。

## 按章节找证据

| 章 | 问题 | 首查入口 | 这次快照证明了什么 |
| --- | --- | --- | --- |
| 01 | 状态由谁改？ | `crates/codegen/xai-grok-shell/src/session/acp_session_impl/spawn.rs`、`crates/codegen/xai-chat-state/src/actor/mod.rs`、`crates/codegen/xai-grok-workspace/src/workspace_ops.rs` | 本地会话由专用线程和 Tokio `LocalSet` 承载，`!Send` 的 `SessionActor` 不跨线程。`ChatStateActor` 独占对话状态和持久化，按顺序处理命令。`WorkspaceOps` 有 `Local` 与经 hub RPC 的 `Proxy` 两种形态。 [会话线程][spawn] · [聊天状态][chat] · [Workspace 形态][ops] |
| 02 | 一次任务为何继续或结束？ | `crates/codegen/xai-grok-shell/src/session/acp_session_impl/{types,turn,turn_end_hooks,interjection}.rs` | `TurnOutcome` 分 `Completed`、`Cancelled`、`MaxTurnsReached`、`StationarityEnded`。后两者在外层直接返回；只有 `Completed` 触发 Stop gate。Stop hook 每回合最多续跑 8 次。重复调用按规范化、排序后的签名判断：Read/Plan 类 4 次提醒、8 次硬停，其他 8 次提醒、12 次硬停，`true` 空命令 4 次硬停。插话在工具批次后、循环开头和返回用户前的安全点取出，没赶上的转为独立输入。 [终态][types] · [硬停][stationarity] · [阈值][thresholds] · [签名][signature] · [Stop gate][stop-gate] · [续跑上限][hooks-cap] · [插话][interject] |
| 02 | 已见流式正文，为什么取消仍有效？ | `crates/codegen/xai-grok-shell/src/session/acp_session_impl/{sampler_turn,cancel}.rs` | 每次采样以随机 `RequestId` 登记进流归属表并带代际编号。取消或改变对话的回退清除登记，晚到的成功被视为撤销，结果和用量都不提交；统计核对时持有归属锁。真实的等待超时按放行处理。 [登记][sample] · [撤销][revoke] · [归属锁][ownership-lock] · [取消][cancel] · [ACP 用户指南][acp] |
| 03 | 第二个工具被拒，第三个能执行吗？ | `crates/codegen/xai-grok-shell/src/session/acp_session_impl/{tool_calls,tool_dispatch,turn}.rs` | 顺序准备下，用户拒绝、取消或改为留言为后续调用生成取消结果，已经批准的调用仍进入执行阶段。`PolicyDeny`（含 auto 分类器拦截）生成“未执行”结果并返回 `ToolLoop::Continue`。用户拒绝使回合以 `Cancelled(PermissionRejected)` 结束，留言作为用户消息加入后继续。批准项用 `FuturesUnordered` 收集，从批次槽位找回原调用，再用 call ID 写回结果；有获准的非只读调用时，归一化后匹配同一路径的批准项均取这一批的锁。 [批次准备][tool-batch] · [批内锁][tool-lock] · [结果配对][tool-result] · [拒绝分支][tool-reject] · [回合处理][turn-batch] |
| 03 | 发现的扩展为何无法调用？ | `crates/codegen/xai-grok-shell/src/agent/folder_trust.rs`、用户指南 09、10 | 项目级 MCP/LSP、权限策略、`AGENTS.md`/`CLAUDE.md` 和 Skills 在启动任何项目服务器之前按工作区解析一次信任。未受信任插件只保留代理 frontmatter；插件代理不能声明 `mcpServers`、hooks 或 `bypassPermissions`。hook 失败一律放行，只有明确 `deny` 阻断；`updatedInput` 通不过 schema 是唯一例外。 [目录信任][trust] · [插件][plugins] · [Hooks 失败放行][hooks-fail] |
| 04 | 工具说成功，为什么文件没变？ | `crates/codegen/xai-grok-tools/src/implementations/grok_build/bash/mod.rs`、`crates/codegen/xai-grok-shell/src/session/acp_session_impl/rewind.rs`、`crates/codegen/xai-grok-workspace/src/session/checkpoint.rs` | 命令工具支持前台和返回 task_id 的后台执行；`auto_background_on_timeout` 默认 false，开启后前台超时转入后台而非杀掉。回退有 `All`、`FilesOnly`、`ConversationOnly`，回退到 N 恢复 N 执行前的状态。文件预览按 agent 最后一次快照检测外部改动；工作区先做 Git 软恢复再恢复文件，文件成功后才丢弃检查点。对话回退向 `updates.jsonl` 追加 `RewindMarker`。 [前台与后台][bash] · [超时转后台][bash-auto] · [回退模式][rewind] · [回退预览][rewind-preview] · [文件与 Git 恢复][workspace] · [回退标记][rewind-marker] |
| 05 | 点了允许，命令怎么还是被拒？ | 用户指南 22、18，`crates/codegen/xai-grok-workspace/src/permission/manager/mod.rs` | 审批顺序为 PreToolUse hook → 规则（deny 优先，其次 ask、allow）→ 记住的授权 → 内置只读 → 模式策略；always-approve 在规则之后短路，deny 在它之前执行。组织可用 `requirements.toml` 禁用 always-approve。沙箱默认 `off`，启动时以 Landlock/Seatbelt 施加到整个进程，不可回收，恢复会话沿用原 profile。workspace/read-only/strict 下 hooks 目录与几份全局配置被内核禁止写入。子进程网络阻断只在 Linux 生效，进程内 HTTP 不受限。明确请求非 off profile 时进程内运行、不走 leader；内置 profile 应用失败告警继续，自定义 profile 应用失败拒绝启动。 [审批顺序][permission-order] · [模式][permission] · [禁用 always-approve][permission-lock] · [deny 先于 always-approve][deny-first] · [沙箱 profile][sandbox] · [写保护][sandbox-protect] · [启动分支][sandbox-start] · [恢复会话][sandbox-resume] · [失败行为][sandbox-failure] |
| 06 | 历史如何重放，追加何时可以重试？ | `crates/codegen/xai-grok-shell/src/session/storage/{mod.rs,jsonl/mod.rs}`、`crates/codegen/xai-grok-shell/src/session/helpers/replay.rs`、`crates/codegen/xai-chat-state/src/commands.rs` | `updates.jsonl` 是事件依据，`chat_history.jsonl` 是可由事件重建的对话缓存（临时文件加改名）。跨压缩点回退顺着 `updates.jsonl` 重放，处理 `CompactionCheckpoint` 与 `RewindMarker`。工作目录切换以严格追加写入对话记录文件 `chat_history.jsonl`（不是 `updates.jsonl`）：加锁 → 按 generation 查重（`AlreadyPresent`）→ 写入（出错为 `NotCommitted`）→ flush、同步文件、同步父目录（出错为 `Committed`），另有 `Indeterminate`。 [事件与对话缓存][storage] · [文件名][storage-files] · [重放][replay] · [严格追加][append] · [三态定义][strict] |
| 06 | 压缩后如何继续？ | `crates/codegen/xai-grok-shell/src/util/config/resolve/compaction.rs`、`crates/codegen/xai-grok-shell/src/session/compaction.rs`、`crates/codegen/xai-chat-state/src/compaction_utils.rs` | 阈值按环境变量、用户按模型配置、用户会话配置、远端按模型设置、远端全局设置逐级查找，回退值为 85%。full replace 的新历史顺序为：系统消息、用户信息前缀、项目指令（逐字；换过工作目录时用新目录的）、最近一次用户请求、摘要与附图路径、从状态重新生成的系统提醒（子代理、MCP、Skills、记忆、工作流、计划模式、goal）。`for_compaction` 清空最近消息，注释说明保留它们几乎不省空间且会诱导重读文件。先写检查点再替换对话。 [阈值解析][threshold] · [组装顺序][compact-build] · [丢弃尾巴][compact-tail] · [提醒重建][compact-reminder] · [检查点与替换][compact-replace] |
| 06 | 观察怎样成为跨会话知识？ | `crates/codegen/xai-grok-config/src/memory_v2.rs`、`crates/codegen/xai-grok-shell/src/session/memory/v2_capture.rs`、`crates/codegen/xai-grok-memory/src/v2.rs` | V2 有独立配置与阶段。捕获发布不可变观察至 `observations/_inbox`，后续整理维护 `topics`，再生成 `MEMORY.md`。批量整理有单独开关。 [配置][memory-config] · [捕获][memory-capture] · [V2 文件布局][memory-v2] |
| 07 | 子代理异步结果何时唤醒父会话？ | `crates/codegen/xai-grok-tools/src/implementations/grok_build/task/{coordinator,admission}.rs`、`crates/codegen/xai-grok-shell/src/agent/subagent/{spawn,handle_request}.rs` | 协调器是单写者 actor，模块内没有共享可变状态。普通会话并发上限回退为 32，超限默认排队。worktree 创建失败回落到共享工作区，恢复复制失败则放弃启动。`will_wake` 取七项判定和协调器 `should_surface` 的交集；七项为后台运行、未取消、自动唤醒开启、阻塞等待者未收件、未显式 kill、goal 未运行、父通道开放。发送在后续阶段进行，父通道及 goal 状态可在两步之间变化。 [唤醒谓词][wake] · [最终判定][wake-verdict] · [实际发送][wake-send] · [并发默认值][admission] · [worktree 处理][isolation] · [恢复复制][resume-copy] · [用户指南][subagents] |
| 07 | 谁持有客户端重连和版本协调？ | `crates/codegen/xai-grok-pager-bin/src/main.rs`、`crates/codegen/xai-grok-shell/src/leader/mod.rs` | 每台机器一个 leader，经 Unix 套接字接入多个客户端，给请求 ID 加命名空间并记录会话归属。只有 leader 版本可解析且严格更旧时才被新客户端替换，版本不可解析则保留。headless 脚本输出格式与远程 headless relay 分开。 [入口][main] · [leader 架构][leader-arch] · [leader 版本比较][leader] · [输出格式][headless] |

## 本轮修正

- 2026-12-11 调整工具实验中 `npm test` 的解释。派发器用重映射后的工具参数和当前工作目录求锁键，取 `file_path`、`path`、`target_file` 中第一个字符串，将相对路径和可解析的别名展开。现有测试断言相对路径、`.`、`..` 以及绝对路径归到同一个键，也核对了符号链接目录下尚未创建的文件。只带 `command` 参数的 shell 调用没有锁键，命令内读取配置文件属于批次外的依赖信息。示例里的测试可能在写入前读取旧配置。 [锁键][tool-lock-key] · [锁覆盖派发][tool-lock-dispatch] · [别名测试][tool-lock-alias-test] · [无路径参数测试][tool-lock-command-test]
- 2026-12-11 将后台子任务的终态、自动唤醒判定和父会话交付分开。协调器向阻塞等待者成功发送快照才设置 `waiter_delivered`。开启完成缓冲且直接派发者仍活动时，孙任务完成摘要进入直接派发者的缓冲，根会话不因此唤醒。现有测试断言孙任务成功、`should_surface` 为假、仅直接派发者缓冲含该任务。 [协调器交付与判定][wake-delivery] · [缓冲路由][wake-buffer] · [孙任务测试][wake-nested-test]
- 2026-12-11 将交互判定改为“允许尝试提交唤醒输入”。`will_wake` 在呈现线程发出提示前决定，实际发送可因 goal 状态变化或通道关闭而放弃。在合成输入交付路径上，父会话确认写入聊天状态后才将完成 ID 标为已报告。现有测试覆盖唤醒排队后被用户输入抢占、已报告标记仍为空、下一次回合间提取恰好补送一份提醒的路径。 [最终判定][wake-verdict] · [实际发送][wake-send] · [确认写入][wake-commit] · [抢占与补送测试][wake-preempt-test]
- 旧版说工作目录切换的三态追加写入 `updates.jsonl`，实际写入的是对话记录文件 `chat_history.jsonl`；新页面只说“对话记录文件”。
- 旧版说“子会话默认和父会话共用工作目录”“嵌套深度默认 1 意味着子代理不能再派子代理”这类推断，新页面不再出现；只保留 worktree 创建失败回落共享工作区这一条有源码的事实。
- 回合步进机重置提示、两个选择型实验的占位文字改为中性说明，不再出现“先猜”。

## 失败预算

请求恢复由错误类型、调用阶段和剩余预算共同决定。HTTP 413 或明确的字节超限可触发剥图重试，已无图片时返回失败。上传中 reset/broken pipe 仅在该错误本身允许重试且请求含图时触发预先剥图。token 超窗转回会话处理，压缩后要重建提示和运行态。 [分类][retry] · [剥图执行][retry-strip] · [压缩实现][compact]

限流重试有独立上限，允许重试时优先使用服务端秒数，缺省用带抖动的退避。避免重复输出是具体调用者的选择。启用 `retry_only_before_output` 且已经观察到输出时结束该请求；默认策略的该字段为 false。 [分类与预算][retry] · [输出边界][retry-output] · [默认设置][retry-config]

## 公开快照中的相关入口

- **Claude 设置导入**由扫描归纳可迁移项，再由用户选定。权限字符串先解析、无对应工具或语法错误的规则会跳过，环境变量和 MCP 配置走各自的来源收集。 [导入扫描][claude]
- **管理员设置**由 `RequirementsToml::from_value` 解析为类型化结构。 `[ui].disable_bypass_permissions_mode` 的组织锁与可切换的用户默认模式分属不同设置。 [解析器][requirements] · [配置参考][config-doc]
- **相对权限规则**计算书写路径与物理 cwd 下的路径候选。普通规则拒绝的处理和用户在弹窗明确拒绝的处理，仍需回到各自的工具批次分支验证。 [路径匹配][path] · [批次准备][tool-batch]

[commit]: https://github.com/xai-org/grok-build/commit/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8
[readme]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/README.md
[rev]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/SOURCE_REV
[pager]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/Cargo.toml#L3
[bin]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager-bin/Cargo.toml#L3
[npm]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/npm/grok/package.json#L3
[spawn]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/spawn.rs#L2549
[chat]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-chat-state/src/actor/mod.rs#L30
[sample]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/sampler_turn.rs#L1716
[cancel]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/cancel.rs
[acp]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/15-agent-mode.md
[tool-batch]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs#L484
[tool-reject]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs#L1923
[rewind]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/rewind.rs#L121
[workspace]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-workspace/src/session/checkpoint.rs#L350
[permission]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md#permission-modes
[sandbox]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md#built-in-profiles
[storage]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/storage/mod.rs#L254
[replay]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/helpers/replay.rs#L1-L4
[append]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/storage/jsonl/mod.rs#L537
[strict]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-chat-state/src/commands.rs#L46
[threshold]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/util/config/resolve/compaction.rs#L38
[compact]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/compaction.rs
[memory-config]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-config/src/memory_v2.rs#L61
[memory-capture]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/memory/v2_capture.rs
[memory-v2]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-memory/src/v2.rs#L185
[trust]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/folder_trust.rs
[plugins]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md#trust-and-security
[coordinator]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/task/coordinator.rs#L1252
[admission]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/task/admission.rs#L6
[isolation]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/subagent/handle_request.rs#L709
[subagents]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md
[main]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager-bin/src/main.rs#L1597
[leader]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/leader/mod.rs#L115
[headless]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md#output-formats
[claude]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/claude_import.rs#L63
[requirements]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-config/src/config_requirements.rs#L167
[config-doc]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/26-config-reference.md#requirementstoml
[path]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-permission-rules/src/policy/path_match.rs#L49

[sandbox-start]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md#L169-L182
[sandbox-failure]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md#L215-L232
[wake]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/subagent/spawn.rs#L437-L479
[wake-verdict]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/subagent/spawn.rs#L385-L434
[wake-send]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/subagent/spawn.rs#L493-L557
[wake-delivery]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/task/coordinator.rs#L1257-L1290
[wake-buffer]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/task/coordinator/completion.rs#L13-L44
[wake-nested-test]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/task/coordinator_tests.rs#L3105-L3121
[wake-commit]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs#L1238-L1246
[wake-preempt-test]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_tests/auto_wake_suppression_tests.rs#L1636-L1693
[retry]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-sampler/src/retry.rs#L93-L143
[retry-strip]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-sampler/src/actor/request_task.rs#L366-L434
[retry-output]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-sampler/src/actor/request_task.rs#L147-L177
[retry-config]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-sampler/src/config.rs#L193-L218

[ops]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-workspace/src/workspace_ops.rs#L1505-L1512
[types]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/types.rs#L92-L113
[stationarity]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs#L2747-L2787
[thresholds]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs#L3884-L3912
[signature]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs#L3922-L3957
[stop-gate]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn_end_hooks.rs#L124-L145
[hooks-cap]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md#L369
[interject]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/interjection.rs#L300-L303
[revoke]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/sampler_turn.rs#L1844-L1862
[ownership-lock]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/sampler_turn.rs#L1816-L1822
[tool-lock]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs#L612-L650
[tool-lock-key]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/util/lock_path.rs#L14-L86
[tool-lock-dispatch]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs#L837-L851
[tool-result]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs#L1008-L1050
[tool-lock-alias-test]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_tests/parallel_dispatch_tests.rs#L471-L505
[tool-lock-command-test]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_tests/parallel_dispatch_tests.rs#L535-L549
[turn-batch]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs#L3823-L3848
[hooks-fail]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md#L189-L191
[bash]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/bash/mod.rs#L1-L8
[bash-auto]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-tools/src/implementations/grok_build/bash/mod.rs#L139-L180
[rewind-preview]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/rewind.rs#L161-L200
[rewind-marker]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/acp_session_impl/rewind.rs#L401-L405
[permission-order]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md#L119-L136
[permission-lock]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/22-permissions-and-safety.md#L104-L113
[deny-first]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-workspace/src/permission/manager/mod.rs#L762-L768
[sandbox-protect]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md#L48-L57
[sandbox-resume]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-pager/docs/user-guide/18-sandbox.md#L188-L204
[storage-files]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/storage/mod.rs#L37-L38
[compact-build]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-chat-state/src/compaction_utils.rs#L920-L999
[compact-tail]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-chat-state/src/compaction_utils.rs#L688-L699
[compact-reminder]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/compaction.rs#L1677-L1828
[compact-replace]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/session/compaction.rs#L1935-L1962
[resume-copy]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/agent/subagent/handle_request.rs#L965-L972
[leader-arch]: https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-shell/src/leader/mod.rs#L1-L33

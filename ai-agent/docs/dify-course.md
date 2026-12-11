# Dify 课程源码核对笔记

2026-12-11 静态核对 `langgenius/dify` 的本地浅检出 `main`，提交 `6370002fa435abe25d579a299216bb33f7968d54`，主题为 “perf(api): isolate External Agent worker runtime and bound memory (#48365)”。本文的默认值指这份源码里的配置回退值。测试证据来自现有断言的阅读。 [Dify 源码快照][commit]

## 用一张退票工单读工作流

示例从工单号、票种和申请时间开始。工作流把政策校验、人工批准、调用退款系统和客户通知写成图。需要读政策原文或汇总异常时，可用 Dify Agent v2 节点生成结构化建议，再把建议交给审批分支。审批后的退款请求可由退票系统以工单 ID 和退款动作形成业务幂等键。

1. **图引擎与应用的边界。** Dify 锁定外置依赖 Graphon `0.9.0` 和源码修订 `58e5c313c8518b25d7db353c0a3262eebfb00186`。Dify 的节点工厂加载 Graphon 和本地节点。工作流入口实例化 Graphon `Engine`，提供图、运行状态、命令通道、文件运行时和容器处理器。 [依赖版本][graphon] · [节点注册][registry] · [执行入口][engine]
2. **等待中。** Human Input v2 以 run 和 node execution 取回已存在的表单。首次运行编译表单并保存收件人后尝试投递，重入读取表单。处于 `WAITING` 时先发 Dify 表单展示事件，再发 Graphon `HitlRequired`。后者携表单会话引用、节点 ID 和标题。全部投递失败且没有发起者 token 时，节点失败。 [表单创建与重入][form-create] · [投递][form-runtime] · [节点状态和事件][human-node]
3. **审批与两类超时。** 主管点击“同意退票”后，节点使用已接受提交中的动作 ID 选择出边，输出规范化字段。表单级 `TIMEOUT` 以成功的节点完成事件走 `__timeout`。工作流全局期限使表单进入 `EXPIRED`。定时任务停止该 run，节点遇到这一状态也会终止图执行。现有测试断言这三条路径，以及处于 `WAITING` 的节点不会从自身时钟推断超时。 [节点出边][human-node] · [超时服务][form-timeout] · [节点状态测试][human-node-test]
4. **暂停快照。** 有暂停持久化配置时，Dify 保存生成请求实体、累计执行时间、Graphon `RuntimeState` 和响应流过滤状态。工作流对象存储持有 JSON，SQL 的 `WorkflowPause` 持对象 key。提交表单时校验 run 为 `PAUSED`，并且已有提交的活跃 checkpoint。仅有 run 状态的空窗返回 `WORKFLOW_NOT_ACTIVE`。兼容的 v1 pause reason 另有旧式关系记录。 [聚合器生成快照][aggregate] · [SQL 发布 checkpoint][pause-store] · [暂停检查][submit]
5. **审批幂等与恢复幂等。** 人工提交与超时处理共享先锁 run 再锁表单的顺序。表单仓库在取行锁后查数据库时钟，达到任一截止时刻即拒收。提交与发恢复消息分属不同操作。IM 路径遇到相同收件人、动作及原始输入的重送，可以补发恢复任务，表单的提交时间保持原值。 [提交事务][submit] · [行锁与截止处理][deadlines] · [截止测试][deadline-test] · [IM 重送][im-repair] · [IM 断点测试][im-test]
6. **恢复从当次暂停认领开始。** worker 从快照还原运行时和响应过滤器，随后在 `FOR UPDATE` 内校验 run 仍为 `PAUSED`、无 stop 请求且 pause ID 与当前未认领的记录相符。接受后原子设置 `resumed_at` 并置 run 为 `RUNNING`。快照可读和任务已投递都只是中间状态。恢复任务的 payload 仅有 run ID，worker 加载当时活跃的 pause，锁内再验证所加载的 ID；这个检查的粒度是 checkpoint 认领。退款接口仍须用业务幂等键查明请求是否已执行。 [worker 读取状态][resume-load] · [worker 认领][resume-exec] · [锁与状态实现][resume-claim] · [stop 先赢时保留取消信号的测试][resume-test]

Human Input v1 和 v2 在这份快照并存。编辑器在 `ENABLE_HITL_IM`、旧节点状态与 v2 默认模板的共同条件下选择可添加版本。课件中的四种表单状态和 IM 重送机制对应上述 v2 路径。 [编辑器目录][catalog]

## Dify Agent v2 在图中做什么

- **识别节点。** 持久化节点类型为 `agent`、版本 `2`，新版 Dify Agent 使用显式 `agent_node_kind=dify_agent`。历史版本为 `2` 的旧 Agent 仍由旧策略处理。 `external_a2a` 由工厂交给 ExternalAgentNode。Workflow 与 Chatflow 的新增节点列表共用 `NEXT_PUBLIC_ENABLE_AGENT_V2`，该前端环境 schema 的默认值为 false。 [节点分流][class-resolution] · [节点数据][agent-data] · [编辑器目录][catalog] · [开关缺省值][frontend-env]
- **冻结作业与每次调用。** 节点由 run 的上下文解析 binding、配置快照、变量和已有会话状态，构造请求交给 `dify-agent` 服务，读取运行事件并检查声明输出。启用 Agent 输出路由后，`switch` 必须返回配置中的稳定路由 ID；类型校验通过后才选择业务出边。若把“按政策应退 120 元”写成字符串，声明为数字的输出可以按该字段配置触发纠正重试。 [节点请求][agent-attempt] · [输出校验与出边][agent-outputs] · [Agent 后端客户端][backend-client]
- **会话归属。** Chatflow 顶层节点开启 `continue_agent_session` 时，工作区归该对话，节点和绑定及适用的会话代际、并行分支参与隔离。关闭后按当前 run 归属。Workflow-as-Tool 还按工具调用 ID 隔离。无 run 的单节点预览按 node execution ID 归属，结束后回收。首次认领把绑定、会话策略与代际写入节点执行记录，恢复校验这些数据，后续编辑草稿无需回写已开始的运行。 [归属计算][session-owner] · [持久化策略和快照][session-store] · [预览生命周期][preview] · [会话设置测试][session-test]
- **端内纠正重试。** 类型校验失败且策略有余额时发新的 Agent backend run，传最近可用会话快照，继承工具额度占用，使用带 `:retry-N` 的运行幂等键。测试覆盖下一次请求确实带上最近快照、额度与经过处理的反馈。缺失快照保留原值，传输中断或缺终态走单独的失败分支。建议 Agent 仅用查询工具生成退票建议，审批后的退款动作由工作流调用。 [重试请求与状态推进][agent-attempt] · [失败路径][agent-outputs] · [重试断言][retry-test]
- **调用历史。** 当前源码保留跨输出重试的工具调用历史。使用量与诊断按本次尝试更新。已有测试检查工具调用历史的顺序、凭据过滤、预算和截断。可用这些日志解释“Agent 查询过哪条政策”，实际退款结果来自退款系统。 [跨重试元数据][agent-attempt] · [调用日志测试][action-test]

## 本地沙箱与外部 Agent

| 组件 | 在退票案例里的角色 | 代码证据 |
| --- | --- | --- |
| `dify-agent` Python 服务 | 接受 Agent backend run，提供取消和运行事件。 | [Agent backend 客户端][backend-client] · [服务路由][backend-routes] |
| `dify-agent-runtime` Go 服务 | 沙箱中的 `shellctl` 管理 tmux job、反向隧道、home 快照和冷恢复状态。这里的 snapshot 存沙箱文件和运行状态。 | [运行时架构][shellctl-doc] · [HTTP 实现][shellctl] · [状态转移测试][shellctl-test] |
| External Agent worker | 独立的 Python Celery worker 为远端 A2A Agent 处理 Send、GetTask、Cancel 和唤醒等持久指令。调用者等待时，Graphon 中的 `ExternalWait` 带 invocation、node execution 和 frame 标识。外部功能默认关闭。 | [调用方节点][external-node] · [任务入口][external-tasks] · [配置][external-config] |

A2A 已知 Task ID 后用 GetTask 查远端结果；业务 POST 发生后结果不明且没有 Task ID 时保留 UNKNOWN。测试分别断言后续查询场景和未知提交场景中，业务发送次数都是 1。唤醒以持久化的确切调用节点或 run 终态认定进展。未认领的 checkpoint 可在 120 秒发布租约过期后重发恢复触发。run 已认领并转为 `RUNNING` 后，当前 External Agent 机制等到原逻辑截止时间再把未消费结果的 run 和调用节点标为失败。 [远端调用测试][external-send-test] · [唤醒实现][external-wake] · [恢复进程崩溃测试][external-wake-test]

HEAD 的 #48365 将 External Agent worker 的 Celery 父进程缩到 broker 和专用任务注册。若 `SECRET_KEY` 缺省，需要额外访问存储读取持久化密钥。spawn 子进程自行初始化 DB、Redis、文件/密钥服务和任务依赖，支持按配置接入日志和遥测。在 dedicated worker 中默认 prefork、prefetch 1、每子进程 2,000 个任务和 1,048,576 KiB RSS 回收阈值。RSS 在任务后检查，0 关闭该阈值。运行和清理与追踪导出分属专用队列和 OPS trace 队列。 [进程启动与资源初始化][worker-app] · [容器入口][worker-entry] · [入口参数测试][worker-test] · [worker 启动测试][worker-bootstrap-test] · [运行契约][external-doc]

[commit]: https://github.com/langgenius/dify/commit/6370002fa435abe25d579a299216bb33f7968d54
[graphon]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/pyproject.toml#L60-L83
[registry]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/node_factory.py#L139-L156
[engine]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/workflow_entry.py#L160-L199
[form-create]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/human_input_v2/form_service.py#L246-L318
[form-runtime]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/human_input_v2/runtime.py#L36-L89
[human-node]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/human_input_v2/node.py#L72-L164
[form-timeout]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/human_input_v2/form_service.py#L436-L507
[human-node-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/core/workflow/nodes/human_input_v2/test_node.py#L183-L276
[aggregate]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/workflow_run_agg.py#L375-L411
[pause-store]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/repositories/sqlalchemy_api_workflow_run_repository.py#L1186-L1250
[submit]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/human_input_v2/submission_service.py#L445-L523
[deadlines]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/repositories/human_input_v2/sqlalchemy_form_repository.py#L297-L367
[deadline-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/repositories/human_input_v2/test_form_repository.py#L430-L480
[im-repair]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/human_input_v2/submission_service.py#L843-L869
[im-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/services/human_input_v2/test_im_webhook_runtime.py#L487-L520
[resume-load]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tasks/app_generate/workflow_execute_task.py#L613-L644
[resume-exec]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tasks/app_generate/workflow_execute_task.py#L763-L799
[resume-claim]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/repositories/sqlalchemy_api_workflow_run_repository.py#L1697-L1744
[resume-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/tasks/app_generate/test_workflow_execute_task.py#L1404-L1467
[catalog]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/web/app/components/workflow/node-catalog.ts#L45-L147
[class-resolution]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/node_factory.py#L159-L193
[agent-data]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/entities.py#L10-L25
[frontend-env]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/web/env.ts#L79-L92
[agent-attempt]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/agent_node.py#L371-L434
[agent-outputs]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/agent_node.py#L470-L576
[backend-client]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/clients/agent_backend/client.py#L104-L159
[backend-routes]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/dify-agent/src/dify_agent/server/routes/runs.py#L36-L108
[session-owner]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/session_store.py#L39-L87
[session-store]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/session_store.py#L233-L322
[preview]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/core/workflow/nodes/agent_v2/workspace_retirement_layer.py#L75-L95
[session-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/core/workflow/nodes/agent_v2/test_session_store.py#L557-L675
[retry-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/core/workflow/nodes/agent_v2/test_agent_node.py#L827-L922
[action-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/core/workflow/nodes/agent_v2/test_tool_activity.py#L858-L981
[shellctl-doc]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/dify-agent-runtime/README.md#L1-L45
[shellctl]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/dify-agent-runtime/internal/server/api.go#L19-L48
[shellctl-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/dify-agent-runtime/internal/server/snapshot_test.go#L40-L168
[external-node]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/adapters/external_agents/workflow_node.py#L289-L358
[external-tasks]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tasks/external_agent_task.py#L17-L66
[external-config]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/configs/feature/external_agents.py#L7-L19
[external-send-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/repositories/external_agents/test_runtime_repository.py#L903-L955
[external-wake]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/adapters/external_agents/workflow_wake.py#L130-L224
[external-wake-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/repositories/external_agents/test_runtime_repository.py#L1729-L1795
[worker-app]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/external_agent_worker_app.py#L29-L104
[worker-entry]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/docker/entrypoint.sh#L5-L35
[worker-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/test_worker_entrypoint.py#L92-L126
[external-doc]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/services/external_agents/README.md#L58-L73
[worker-bootstrap-test]: https://github.com/langgenius/dify/blob/6370002fa435abe25d579a299216bb33f7968d54/api/tests/unit_tests/test_external_agent_worker_app.py#L247-L289

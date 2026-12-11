# 项目课源码核对 · 2026 年 12 月 11 日

按纽约本地日期记录。各仓库只取跟踪分支当时的最新一层提交。开发分支、预览版和公开同步镜像所能说明的范围各有不同。下面的判断来自固定提交中的实现、文档及测试断言。网站实验是教学模拟，本次未运行上游产品或测试套件。

| 项目与源码 | 分支 | 课堂上值得改变的一个条件 | 实现与反例 |
|---|---|---|---|
| [Codex `eddf6d54f2ba`](https://github.com/openai/codex/commit/eddf6d54f2ba8a7599ceab8b80fbfef077a5dcb6) | `main` | 让目标保持活跃，观察回合完成后，新一轮是否还要等待空闲与准入。 | [核对记录](codex-course.md) |
| [Grok Build `2bdd1d6a6369`](https://github.com/xai-org/grok-build/commit/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8) | `main` | 改成嵌套任务后，谁先收到摘要？本次公开分支仍是 9 月 29 日的提交，新增的是对已有行为的核查。 | [核对记录](grok-course.md) |
| [DeepSeek Harness `741a7ae1a55f`](https://github.com/deepseek-ai/deepseek-harness/commit/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90) | `master` | 在认领输入、明确拒绝、开始步骤三个时点分别停止。只有部分路径会把输入放回队列。 | [核对记录](deepseek-harness-runtime.md) |
| [Pi Agent `67b13e5dacc7`](https://github.com/earendil-works/pi/commit/67b13e5dacc7b7b26e13b4e6874fdf54853141fd) | `main` | 一台服务器仍在连接。对比脚本中的命名调用、跨库搜索与独立工具搜索的等待时机。 | [核对记录](pi-agent-runtime.md) |
| [OpenCode `63b3fa093b02`](https://github.com/anomalyco/opencode/commit/63b3fa093b022cc16b9ed0d528ee56633c84e0fd) | `dev` | 删去可恢复的执行快照，再让同一个持久工具等待进程重启。会话接管和工具接续有各自的前提。 | [核对记录](opencode-course.md) |
| [OpenClaw `a2b2087e9ecc`](https://github.com/openclaw/openclaw/commit/a2b2087e9ecc182e65c3fdd213e21af051580030) | `main` | 区分父会话忙、唤醒失败和已经启动后投递失败，逐步追到父转录或通道回执。 | [核对记录](openclaw-course.md) |
| [Hermes Agent `56b897886c47`](https://github.com/NousResearch/hermes-agent/commit/56b897886c4709c56b915c6e8b3bf90654052fca) | `main` | 指定设备离线时检查任务的绑定。对照新尾部追加与历史回退，判断旧摘要还能否使用。 | [核对记录](hermes-course.md) |
| [Dify `6370002fa435`](https://github.com/langgenius/dify/commit/6370002fa435abe25d579a299216bb33f7968d54) | `main` | 同一笔退票在确认、超时和全局过期后走不同路径。恢复认领和退款去重需要不同的记录。 | [核对记录](dify-course.md) |

## 版本边界

- OpenCode 旧课引用 `73a0eae88de4`。这次同步前工作树在 `b2f1864f33b9`，课程的变化应与前者对照。
- DeepSeek 本次读取的是 `0.3.0-alpha.1`。插件、工具和权限的细节另见[能力核对](deepseek-harness-capabilities.md)。
- Pi 本次读取 Coding Agent 1.10.0。工具和客户端的能力边界见[能力核对](pi-coding-agent-capabilities.md)。
- OpenClaw 的包清单写着 `2026.12.8`。更新日志可能预先记录下一版内容，课程以本次提交中的运行路径为准。
- Dify 的外部 Agent 需要显式启用。原生工作流恢复、外部 Agent 任务恢复、票务系统的业务幂等各有适用范围。

## 再次核查

在应用站目录运行 `npm test`，检查首页、课程、证据笔记和[版本清单](../scripts/source-snapshots.json)是否引用同一修订。再运行 `npm run check:sources -- /path/to/opensource-harness`。后者只读本地 Git 对象，逐一检查提交、文件或目录以及引用行范围。行号仍然有效也可能指到无关代码，更新时仍需人工核对符号和断言。

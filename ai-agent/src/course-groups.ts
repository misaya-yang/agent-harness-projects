import { topicCourses, type TopicGroup } from "./topic-catalog";

export const courseGroups: Record<string, TopicGroup[]> = {
  dify: [
    { title: "一次退票怎样执行", note: "先分清谁在做决定，再跟到人确认、任务恢复的那一刻。", ids: ["boundary", "pause", "resume"] },
    { title: "重试时带上什么", note: "区分会话、工作区和一次请求的预算。", ids: ["scope", "retry"] },
    { title: "交给外部服务", note: "把工作流的状态和远端任务的结果对上。", ids: ["external"] },
  ],
  codex: [
    { title: "全局", note: "Codex 在模型外面加了什么，四层各自拥有什么事实。", ids: ["overview"] },
    { title: "内核的三个押注", note: "谁判停，模型看到什么，命令碰得到什么。", ids: ["loop", "context", "safety"] },
    { title: "把内核接进真实世界", note: "工具怎样公布，界面怎样接入，扩展和子代理怎样收紧。", ids: ["tools", "platform", "customization"] },
    { title: "收束", note: "失败时信什么，再回到全局图。", ids: ["practice"] },
  ],
  grok: [
    { title: "全局", note: "Grok Build 在模型外面加了什么，为什么每份状态只有一个写者。", ids: ["architecture"] },
    { title: "回合与工具", note: "谁宣布一轮结束，一批工具怎样按顺序问、并行地跑。", ids: ["turn", "tools"] },
    { title: "副作用与边界", note: "“成功”要到哪里取证，审批和沙箱各管什么。", ids: ["workspace", "safety"] },
    { title: "长时间运行", note: "会话怎样只追加、可压缩，子代理完成后父代理何时醒来。", ids: ["sessions", "agents"] },
    { title: "收束", note: "失败时先分类，再回到全局图。", ids: ["practice"] },
  ],
  deepseek: [
    { title: "全局图", note: "最小循环会在哪里坏，dsh 用哪一部分接住？", ids: ["overview"] },
    { title: "组装与控制", note: "插件树怎样叠出来，插话在哪个边界生效？", ids: ["composition", "loop"] },
    { title: "事实与执行", note: "日志怎样变成请求，工具怎样按序提交、受谁约束？", ids: ["session", "tools", "capabilities"] },
    { title: "长任务", note: "压缩事务与可续联子代理。", ids: ["context", "extensions"] },
    { title: "失败与全貌", note: "崩溃后信哪条事实，回到全局图。", ids: ["practice"] },
  ],
  pi: [
    { title: "全局", note: "Pi 在模型外面加了什么，小内核守住哪几条不变量。", ids: ["layers"] },
    { title: "内核的三个押注", note: "谁决定停，调用和结果怎样配对，模型差异关在哪里。", ids: ["loop", "tools", "providers"] },
    { title: "把内核接进真实世界", note: "会话树怎样只追加，边界画在哪里，外壳等哪个信号。", ids: ["sessions", "extensions", "protocol"] },
    { title: "收束", note: "失败时各归其位，再回到全局图。", ids: ["practice"] },
  ],
  opencode: [
    { title: "全局与输入", note: "会话放在哪里，输入什么时候被模型看到？", ids: ["overview", "loop"] },
    { title: "状态与工具", note: "服务端投影、每步工具快照与审批顺序。", ids: ["server", "tools", "permission"] },
    { title: "长会话与协作", note: "指令基线、压缩书签与子代理会话。", ids: ["system", "subagent"] },
    { title: "失败与全貌", note: "重启恢复、预算与排障。", ids: ["practice"] },
  ],
  openclaw: [
    { title: "全局", note: "常驻助理会在哪几处坏掉，OpenClaw 用哪一部分接住？", ids: ["overview"] },
    { title: "常驻与运行", note: "谁定同一会话的先后，谁叫醒助理，谁按继续键。", ids: ["gateway", "loop-stack"] },
    { title: "跨过重启的东西", note: "进度从已提交的记录里读；记住过去是四件事。", ids: ["state", "memory"] },
    { title: "边界与协作", note: "命令凭什么放行，子代理的结果怎样才算送到。", ids: ["approval", "soul"] },
    { title: "收束", note: "重试之前信什么，再回到全局。", ids: ["practice"] },
  ],
  hermes: [
    { title: "全局", note: "Hermes 在模型外面加了哪几层，它自己写下的两条不变量。", ids: ["overview"] },
    { title: "回合内核的三个押注", note: "回合归谁，崩溃后信什么，一批工具怎么排。", ids: ["loop", "state", "tools"] },
    { title: "常驻的代价", note: "前缀不改写，学习不阻塞。", ids: ["compaction", "learning"] },
    { title: "多入口与后台", note: "一个会话权威多扇窗，后台结果等空闲回流。", ids: ["gateway", "cron"] },
    { title: "收束", note: "失败时信什么，再回到全局图。", ids: ["practice"] },
  ],
};

for (const course of topicCourses) courseGroups[course.id] = course.groups;

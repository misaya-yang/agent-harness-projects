// One question group can be reached from a principle and a concrete implementation.
// Keep both directions on the same record so links cannot drift apart.
export type InterviewLink = {
  group: string;
  prompt: string;
  concept: [string, string];
  project?: [string, string];
};

export const interviewLinks: InterviewLink[] = [
  { group: "harness#editing", prompt: "多人编辑时怎么避免改错行？", concept: ["tools#results", "工具回执"], project: ["grok#workspace", "Grok 的工作区"] },
  { group: "harness#scheduling", prompt: "两个调用谁先跑，结果按什么顺序回？", concept: ["tools#execution", "工具编排"], project: ["codex#tools", "Codex 工具管线"] },
  { group: "harness#safety", prompt: "审批通过后，操作为什么仍可能失败？", concept: ["harness#permissions", "权限与副作用"], project: ["grok#safety", "Grok 两道检查"] },
  { group: "harness#context", prompt: "换掉开头的时间戳，有多少缓存还能用？", concept: ["context#cache", "前缀缓存"], project: ["hermes#compaction", "Hermes 压缩与缓存"] },
  { group: "harness#delegation", prompt: "子代理应该带回哪些证据？", concept: ["multi-agent#delegation", "任务委派"], project: ["grok#agents", "Grok 子代理"] },
  { group: "harness#recovery", prompt: "外部写入超时，要不要重发？", concept: ["harness#errors", "错误与重试"], project: ["hermes#tools", "Hermes 工具记账"] },
  { group: "harness#evaluation", prompt: "如何验证压缩有没有丢掉约束？", concept: ["context#compaction", "上下文压缩"], project: ["deepseek#context", "DeepSeek 的历史重建"] },
  { group: "harness#delivery", prompt: "改完代码，如何证明已经交付？", concept: ["eval#graders", "验收与评分器"], project: ["codex#practice", "Codex 故障排查"] },
  { group: "tools#design", prompt: "工具按接口拆，还是按任务拆？", concept: ["tools#design", "工具设计"], project: ["pi#extensions", "Pi 的扩展边界"] },
  { group: "tools#dispatch", prompt: "找不到工具和选错工具怎么区分？", concept: ["tools#selection", "候选与选择"], project: ["opencode#tools", "OpenCode 的工具快照"] },
  { group: "tools#feedback", prompt: "工具返回的内容太长，应该留下什么？", concept: ["tools#results", "结果回注"], project: ["pi#loop", "Pi 的调用配对"] },
  { group: "tools#contracts", prompt: "字段合法，为什么还可能改错订单？", concept: ["tools#schema", "参数校验"] },
  { group: "tools#transactions", prompt: "一次用户确认究竟覆盖哪次写入？", concept: ["personal#trust", "权限与确认"], project: ["openclaw#approval", "OpenClaw 的审批"] },
  { group: "tools#operating", prompt: "多层重试为什么会耗尽预算？", concept: ["harness#stop", "停止与预算"], project: ["openclaw#practice", "OpenClaw 排障"] },
  { group: "memory#write", prompt: "一次性要求能写成长期偏好吗？", concept: ["memory#write", "写入时机"], project: ["hermes#learning", "Hermes 的后台学习"] },
  { group: "memory#read", prompt: "相关性高的旧偏好还能用吗？", concept: ["memory#retrieval", "召回打分"], project: ["openclaw#memory", "OpenClaw 的记忆"] },
  { group: "memory#verify", prompt: "怎么证明一条记忆已被删除？", concept: ["memory#forgetting", "遗忘与整合"] },
  { group: "memory#evidence", prompt: "用户说过的话与已经做过的事怎么区分？", concept: ["memory#representation", "记忆的存储形态"], project: ["codex#context", "Codex 的两份历史"] },
  { group: "memory#retrieval", prompt: "检索怎样同时保住编号和语义？", concept: ["rag#hybrid", "混合检索"] },
  { group: "memory#maintenance", prompt: "两条互相矛盾的记忆，哪条有效？", concept: ["memory#update", "更新与冲突"] },
  { group: "multi-agent#divide", prompt: "什么任务拆开反而更慢？", concept: ["multi-agent#when", "拆分决策"] },
  { group: "multi-agent#coordinate", prompt: "接收任务后，什么时候才能报完成？", concept: ["multi-agent#lifecycle", "子任务生命周期"], project: ["openclaw#soul", "OpenClaw 完成投递"] },
  { group: "multi-agent#judge", prompt: "三份答案相同，证据真的增加了吗？", concept: ["multi-agent#aggregation", "聚合验证"] },
  { group: "multi-agent#topology", prompt: "三个代理如何共享一份预算？", concept: ["multi-agent#failure", "失败与成本"] },
  { group: "multi-agent#protocols-team", prompt: "重试之后如何识别迟到的回执？", concept: ["multi-agent#communication", "通信与共享"], project: ["opencode#subagent", "OpenCode 的子代理"] },
  { group: "multi-agent#audit-team", prompt: "交叉审查怎样避免相互暗示？", concept: ["multi-agent#practice", "多代理设计评审"] },
  { group: "langchain#runtime", prompt: "如何把审批落实成必须经过的步骤？", concept: ["harness#minimal-loop", "最小循环"], project: ["codex#loop", "Codex 的回合"] },
  { group: "langchain#state", prompt: "中断恢复时，哪些代码会重新执行？", concept: ["harness#state", "状态与恢复"], project: ["opencode#system", "OpenCode 的恢复点"] },
  { group: "langchain#operate", prompt: "结构化输出怎样发现业务错误？", concept: ["tools#practice", "工具评审"] },
  { group: "langchain#routing", prompt: "如何合并多个节点写回的结果？", concept: ["multi-agent#concurrency", "并发与冲突"] },
  { group: "langchain#isolation", prompt: "跨用户复用缓存时怎样隔离身份？", concept: ["memory#governance", "记忆作用域"], project: ["deepseek#capabilities", "DeepSeek 的执行边界"] },
  { group: "langchain#debugging", prompt: "怎样根据事件找到第一个错误？", concept: ["harness#observability", "可观测性"], project: ["deepseek#session", "DeepSeek 事件日志"] },
  { group: "frontier#operations", prompt: "轨迹和最终结果各自能证明什么？", concept: ["eval#trajectory", "轨迹归因"] },
  { group: "frontier#protocols", prompt: "怎样判读工具协议的新能力？", concept: ["tools#mcp", "MCP 协议"] },
  { group: "frontier#research", prompt: "跨会话记忆改变了模型的哪些输入？", concept: ["memory#taxonomy", "记忆分层"] },
  { group: "frontier#interfaces", prompt: "能定位引用，能证明结论吗？", concept: ["rag#assembly", "证据与引用"] },
  { group: "frontier#background", prompt: "后台运行改善的是哪一种延迟？", concept: ["personal#always-on", "常驻与唤醒"], project: ["openclaw#gateway", "OpenClaw 会话入口"] },
  { group: "frontier#governance", prompt: "报告中的百分比，分母是什么？", concept: ["eval#stats", "统计与方差"] },
  { group: "frontier#learning", prompt: "单步表现提升了，任务完成率呢？", concept: ["eval#why", "评测对象"] },
];

export function addStudyLinks(container: HTMLElement, item: InterviewLink): void {
  const links = document.createElement("div");
  links.className = "qa-reading";
  links.append("回读");
  for (const ref of [item.concept, item.project]) {
    if (!ref) continue;
    const link = document.createElement("a");
    link.href = "/" + ref[0];
    link.textContent = ref[1];
    links.append(link);
  }
  container.append(links);
}

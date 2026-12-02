// 通用技术专题的单一目录。series-nav、chapter-reader 与学习进度都从这里读取，
// 新增或调整章节时只改这一处，再同步对应页面的 section id。
export type TopicChapter = readonly [id: string, label: string];
export type TopicGroup = { title: string; note: string; ids: string[] };
export type TopicCourse = {
  id: string;
  name: string;
  code: string;
  description: string;
  chapters: TopicChapter[];
  groups: TopicGroup[];
};

export const topicCourses: TopicCourse[] = [
  {
    id: "harness",
    name: "Agent Harness",
    code: "TOPIC / RUNTIME",
    description: "循环、停止条件、状态恢复与权限",
    chapters: [["minimal-loop", "最小循环"], ["stop", "停止与预算"], ["messages", "消息协议"], ["state", "状态与恢复"], ["errors", "错误与重试"], ["permissions", "权限与副作用"], ["steering", "插话与中断"], ["observability", "可观测性"], ["practice", "设计评审"]],
    groups: [
      { title: "内核循环", note: "一次请求怎样变成多次模型调用，又在什么时候停下？", ids: ["minimal-loop", "stop", "messages"] },
      { title: "状态与失败", note: "进程崩溃、网络断开、工具报错之后从哪里继续？", ids: ["state", "errors"] },
      { title: "控制与治理", note: "谁批准副作用，用户怎样插话，事后怎样复盘？", ids: ["permissions", "steering", "observability"] },
      { title: "工程判断", note: "把前八章组合成一份可评审的运行时设计。", ids: ["practice"] },
    ],
  },
  {
    id: "tools",
    name: "工具管理",
    code: "TOPIC / ACTIONS",
    description: "工具定义、规模化选择、执行与安全",
    chapters: [["anatomy", "工具定义"], ["design", "设计原则"], ["schema", "参数与校验"], ["selection", "规模与选择"], ["execution", "执行编排"], ["results", "结果回注"], ["mcp", "MCP 协议"], ["security", "工具安全"], ["practice", "工具评审"]],
    groups: [
      { title: "定义", note: "模型从工具定义里读到什么，参数出错时怎样自我修复？", ids: ["anatomy", "design", "schema"] },
      { title: "规模与执行", note: "工具变多、变慢、输出变大时，宿主怎样调度？", ids: ["selection", "execution", "results"] },
      { title: "生态与安全", note: "接入外部工具时，信任边界画在哪里？", ids: ["mcp", "security"] },
      { title: "工程判断", note: "评审一套真实工具集。", ids: ["practice"] },
    ],
  },
  {
    id: "context",
    name: "上下文工程",
    code: "TOPIC / MODEL INPUT",
    description: "请求组成、预算、缓存、压缩与隔离",
    chapters: [["anatomy", "请求解剖"], ["budget", "预算分配"], ["cache", "顺序与缓存"], ["instructions", "指令分层"], ["retrieval", "按需加载"], ["compaction", "压缩"], ["isolation", "上下文隔离"], ["failure", "失败模式"], ["practice", "上下文评审"]],
    groups: [
      { title: "组成与预算", note: "一次请求由什么组成，token 花在哪里，怎样排序才能命中缓存？", ids: ["anatomy", "budget", "cache"] },
      { title: "写入什么", note: "哪些信息常驻，哪些在需要时才加载？", ids: ["instructions", "retrieval"] },
      { title: "收缩与隔离", note: "窗口快满时保留什么，怎样防止无关信息污染判断？", ids: ["compaction", "isolation", "failure"] },
      { title: "工程判断", note: "为一个长任务设计完整的上下文策略。", ids: ["practice"] },
    ],
  },
  {
    id: "memory",
    name: "记忆管理",
    code: "TOPIC / CONTINUITY",
    description: "写入、召回、更新、遗忘与作用域",
    chapters: [["taxonomy", "记忆分层"], ["write", "写入时机"], ["representation", "存储形态"], ["retrieval", "召回打分"], ["update", "更新与冲突"], ["forgetting", "遗忘与整合"], ["procedural", "程序性记忆"], ["governance", "作用域与评测"], ["practice", "记忆评审"]],
    groups: [
      { title: "记忆模型", note: "日志、上下文与长期记忆各管什么，何时写、写成什么形态？", ids: ["taxonomy", "write", "representation"] },
      { title: "读与改", note: "怎样取回相关记忆，新旧事实冲突时以谁为准，何时忘掉？", ids: ["retrieval", "update", "forgetting"] },
      { title: "经验与治理", note: "把做事方法沉淀下来，并控制谁能读到哪些记忆。", ids: ["procedural", "governance"] },
      { title: "工程判断", note: "评审一套个人助理的记忆系统。", ids: ["practice"] },
    ],
  },
  {
    id: "rag",
    name: "RAG",
    code: "TOPIC / RETRIEVAL",
    description: "切块、混合检索、重排、引用与评测",
    chapters: [["why", "何时检索"], ["chunking", "切块"], ["embedding", "向量与索引"], ["hybrid", "混合检索"], ["rerank", "重排"], ["query", "查询改写"], ["assembly", "组装与引用"], ["agentic", "Agentic RAG"], ["practice", "评测与排障"]],
    groups: [
      { title: "入库", note: "什么问题值得检索，文档怎样切块、编码和建索引？", ids: ["why", "chunking", "embedding"] },
      { title: "召回", note: "怎样把对的片段排进前几名？", ids: ["hybrid", "rerank", "query"] },
      { title: "生成与迭代", note: "片段怎样组装成有出处的答案，Agent 何时继续检索？", ids: ["assembly", "agentic"] },
      { title: "工程判断", note: "用指标定位一条坏答案出在哪一环。", ids: ["practice"] },
    ],
  },
  {
    id: "eval",
    name: "Agent 评测",
    code: "TOPIC / QUALITY",
    description: "数据集、评分器、统计、环境与线上闭环",
    chapters: [["why", "评测对象"], ["datasets", "数据集"], ["graders", "评分器"], ["judge", "LLM 评审"], ["stats", "统计与方差"], ["environments", "评测环境"], ["trajectory", "轨迹分析"], ["online", "线上闭环"], ["practice", "评测评审"]],
    groups: [
      { title: "定义", note: "评的是哪一步、哪条轨迹还是最终状态，题目从哪里来？", ids: ["why", "datasets"] },
      { title: "打分", note: "谁来判对错，判分本身有多可信，差异是不是噪声？", ids: ["graders", "judge", "stats"] },
      { title: "环境与闭环", note: "怎样复现运行、归因失败，并把线上问题变回测试？", ids: ["environments", "trajectory", "online"] },
      { title: "工程判断", note: "为一个 Agent 搭建可信的评测体系。", ids: ["practice"] },
    ],
  },
  {
    id: "multi-agent",
    name: "多 Agent",
    code: "TOPIC / DELEGATION",
    description: "拆分决策、编排模式、委派与聚合",
    chapters: [["when", "何时拆分"], ["patterns", "编排模式"], ["delegation", "任务委派"], ["communication", "通信与共享"], ["lifecycle", "子任务生命周期"], ["concurrency", "并发与冲突"], ["aggregation", "聚合与验证"], ["failure", "失败与成本"], ["practice", "架构评审"]],
    groups: [
      { title: "拆分决策", note: "什么时候值得多开一个 Agent，用哪种拓扑，交接时写什么？", ids: ["when", "patterns", "delegation"] },
      { title: "协同运行", note: "Agent 之间怎样传递信息、确认完成、避免互相覆盖？", ids: ["communication", "lifecycle", "concurrency"] },
      { title: "质量与成本", note: "多份结果怎样合并验证，token 和错误为什么会放大？", ids: ["aggregation", "failure"] },
      { title: "工程判断", note: "评审一个多 Agent 研究系统。", ids: ["practice"] },
    ],
  },
  {
    id: "personal",
    name: "Personal Agent",
    code: "TOPIC / PERSONAL",
    description: "常驻唤醒、跨应用会话、个人信息流向、确认与 computer use 沙箱",
    chapters: [["always-on", "常驻与唤醒"], ["channels", "跨应用入口"], ["context", "个人上下文"], ["trust", "权限与确认"], ["computer-use", "操作电脑与沙箱"], ["practice", "设计评审"]],
    groups: [
      { title: "常驻与入口", note: "它怎样醒来，消息从哪个应用进来、该听谁的？", ids: ["always-on", "channels"] },
      { title: "知道多少，能做多少", note: "个人信息流向哪里，哪些动作要停下来问？", ids: ["context", "trust"] },
      { title: "动手", note: "替你操作电脑时，怎样少出错、出了错怎样兜底？", ids: ["computer-use"] },
      { title: "工程判断", note: "评审一个替你处理杂事的个人助手。", ids: ["practice"] },
    ],
  },
];

export const topicIds = topicCourses.map((course) => course.id);

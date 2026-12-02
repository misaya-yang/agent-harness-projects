/* DeepSeek Harness 课程第一章：最小循环的八个故障点 × dsh 的结构全局图。
 * 点击左侧故障点（或下方按钮），右侧点亮负责接住它的部分，并给出对应章节。纯点击驱动，无定时器。 */

interface Fault {
  title: string;
  naive: string;
  answer: string;
  cost: string;
  parts: string[];
  chapter: string;
  chapterName: string;
}

const TOTAL = 8;

const FAULTS: Record<string, Fault> = {
  "1": {
    title: "改了核心却没生效，换个部件要动源码",
    naive: "循环、请求构造、工具调度写在一个核心里，扩展只能用预留钩子；钩子不够就 fork，说不清线上跑的是哪一版。",
    answer: "没有特权内核。循环、模型适配器、工具、会话存储都是 Cordis 插件，Profile 把组合包和三层 patch 叠成一棵插件树；patch 按 id 整行替换，最终树可以直接导出。",
    cost: "读单个配置文件看不出系统行为，覆盖关系取决于叠加顺序，排障要看导出的最终树。",
    parts: ["profile", "surfaces"],
    chapter: "composition",
    chapterName: "02 一切皆插件",
  },
  "2": {
    title: "用户在 agent 干活时插话",
    naive: "模型这一步没调工具就算结束；中途补的话要么丢掉，要么硬塞进一个已经发出的请求。",
    answer: "输入先进 Inbox 的两条队列：steer 进 next-step 并唤醒，followup 进 next-turn，inject 进 next-step 但不唤醒。工具不再欠请求、next-step 为空时回合才结束，队列的每次变化都先写进日志。",
    cost: "插话最快也要等当前这批工具跑完；投递方式选错，模型看起来就像没听见。",
    parts: ["loop", "log"],
    chapter: "loop",
    chapterName: "03 收件箱与步边界",
  },
  "3": {
    title: "崩溃后不知道模型看到了什么",
    naive: "一个消息数组既当请求输入又当存档，界面、持久化、压缩都在改它；崩在请求和结果之间就没有任何记录。",
    answer: "每个会话一本只追加的事件日志，模型历史是 Surface 折叠出的投影。“模型可见即已记录”：每个请求都能从日志重建，实时流式帧不算事实。",
    cost: "插件想让模型多看一点东西，必须先设计事件和投影；结算前崩溃，界面上那段流式文字就没了。",
    parts: ["log"],
    chapter: "session",
    chapterName: "04 日志与投影",
  },
  "4": {
    title: "工具并行，结果乱序，拦截只有一道",
    naive: "全部同时派发、谁先完成谁先写回；没声明就当能并行；审批框点了允许就再没人能拦。",
    answer: "调用先写 tool/call、参数冻结，再过 pre-execute、只能拒绝的单调守卫、包裹执行和 post-execute。只有分类器明确返回 true 才并行，结果按调用顺序提交。",
    cost: "快结果要等慢结果；没写分类器的工具全部串行。",
    parts: ["tools", "log"],
    chapter: "tools",
    chapterName: "05 工具管线",
  },
  "5": {
    title: "命令有副作用，执行位置还想换",
    naive: "工具直接调本机文件 API 和子进程；沙箱是工具里的一个 if，后端不可用时最省事的写法就是跳过它。",
    answer: "能力藏在接口后面：工具只认 ctx.fs、ctx.subprocess、ctx.sandbox，换执行世界只换 Provider。沙箱后端缺失报 SANDBOX_UNAVAILABLE，审批只给一次调用开例外。",
    cost: "每项能力都要把定义、提供方、消费方一起设计；没有可用沙箱的机器上受限执行跑不起来。",
    parts: ["seams"],
    chapter: "capabilities",
    chapterName: "06 能力接口与沙箱",
  },
  "6": {
    title: "历史越来越长",
    naive: "超过阈值就让模型写摘要直接换上去，默认摘要更短、期间会话没变、没切断工具配对。",
    answer: "压缩按事务做：选区不切断调用与结果，compaction/start 写进日志当锁，摘要回来后验证会话未变、确实变小，才记录替换；原事件一条不删。",
    cost: "摘要会丢细节；验证不过的压缩白花了一次摘要请求。",
    parts: ["compaction", "log"],
    chapter: "context",
    chapterName: "07 压缩事务",
  },
  "7": {
    title: "后台子代理随宿主重启消失",
    naive: "子代理是内存里的一个句柄，跟进程同生共死；发消息要等对方处理完才返回。",
    answer: "可续联子代理是有持久 Session、身份和 Inbox 的 agent。send_message 投进目标 Inbox，已卸载就读日志冷恢复；messageId 只确认入箱。",
    cost: "入箱、回复、完成是三个独立观察点，调用方要分别查证。",
    parts: ["subagent", "log"],
    chapter: "extensions",
    chapterName: "08 可续联子代理",
  },
  "8": {
    title: "失败了重试，副作用做了两次",
    naive: "流断了就原样重发；崩溃后要么当工具成功了，要么再跑一遍。",
    answer: "检查点在模型请求、顶层工具体和下一步之前落盘，失败即不执行。恢复补齐日志尾部：没有 tool/call 补 TOOL_NOT_STARTED，有 call 没 result 补 TOOL_OUTCOME_UNKNOWN。",
    cost: "日志只知道调用记下了，不知道外部世界变没变；结果未知时要先核对再决定。",
    parts: ["log", "tools"],
    chapter: "practice",
    chapterName: "09 失败与全貌",
  },
};

export function initDshOverview(root: HTMLElement | null): void {
  if (!root) return;
  const title = root.querySelector<HTMLElement>("[data-ov-title]");
  const naive = root.querySelector<HTMLElement>("[data-ov-naive]");
  const answer = root.querySelector<HTMLElement>("[data-ov-answer]");
  const cost = root.querySelector<HTMLElement>("[data-ov-cost]");
  const link = root.querySelector<HTMLAnchorElement>("[data-ov-link]");
  const status = root.querySelector<HTMLElement>("[data-status]");

  const select = (id: string): void => {
    const fault = FAULTS[id];
    if (!fault) return;
    root.querySelectorAll<SVGGElement>("[data-ov-fault]").forEach((g) => g.classList.toggle("is-lit", g.dataset.ovFault === id));
    root.querySelectorAll<SVGGElement>("[data-ov-layer]").forEach((g) =>
      g.classList.toggle("is-lit", fault.parts.includes(g.dataset.ovLayer ?? "")),
    );
    root.querySelectorAll<HTMLButtonElement>("button[data-ov-pick]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.ovPick === id)),
    );
    if (title) title.textContent = `故障 ${id} · ${fault.title}`;
    if (naive) naive.textContent = fault.naive;
    if (answer) answer.textContent = fault.answer;
    if (cost) cost.textContent = fault.cost;
    if (link) {
      link.href = `#${fault.chapter}`;
      link.textContent = `去读：${fault.chapterName} →`;
      link.hidden = false;
    }
    if (status) status.textContent = `fault ${id} / ${TOTAL}`;
  };

  root.addEventListener("click", (event) => {
    const target = (event.target as Element).closest<HTMLElement | SVGGElement>("[data-ov-pick], [data-ov-fault]");
    if (!target) return;
    const id = (target as HTMLElement).dataset.ovPick ?? (target as HTMLElement).dataset.ovFault;
    if (id) select(id);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = (event.target as Element).closest<SVGGElement>("[data-ov-fault]");
    if (!target?.dataset.ovFault) return;
    event.preventDefault();
    select(target.dataset.ovFault);
  });
}

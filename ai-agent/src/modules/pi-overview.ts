/* Pi 课程第一章：最小循环的故障点 × Pi 分层全局图。
 * 点击左侧故障点（或下方按钮），右侧点亮负责接住它的层，并给出对应章节。纯点击驱动，无定时器。 */

interface Fault {
  title: string;
  naive: string;
  answer: string;
  cost: string;
  layers: string[];
  chapter: string;
  chapterName: string;
}

const FAULTS: Record<string, Fault> = {
  "1": {
    title: "什么时候停，用户中途插话交给谁",
    naive: "模型这一步没调工具就算结束，再加一个写死的请求上限；用户补的话要么丢掉，要么硬塞进正在进行的请求。",
    answer: "agent-core 只按事件推进：每个回合结束时看工具结果、转向队列和跟进队列，有新事实就再请求一次。循环自己不数轮数，结束权交给宿主的 finishTurn 钩子。",
    cost: "宿主不接预算，循环就不会因为跑得久而停；Steer 要等整批工具落定才送达。",
    layers: ["loop", "session"],
    chapter: "loop",
    chapterName: "02 事件循环",
  },
  "2": {
    title: "工具并行、参数截断、中途取消",
    naive: "谁先完成谁先写回；截断的调用照常执行；取消时什么都不留，历史里出现只有调用、没有结果的孤儿。",
    answer: "配对是内核不变量：预备按调用顺序，执行可以并发，写回只认调用顺序；截断的批次整批写错误结果，取消时未开始的调用补一条 Operation aborted。",
    cost: "慢工具会让同批的快结果一起等着进历史；截断时前面也许完好的调用也要重发。",
    layers: ["tools"],
    chapter: "tools",
    chapterName: "03 调用配对",
  },
  "3": {
    title: "会话中途换一个模型",
    naive: "在循环里为每家 API 写分支：这家截短工具 ID，那家删掉 thinking；每种 SDK 的异常各写一套 catch。",
    answer: "pi-ai 只暴露一种输入和一种事件流；按目标模型重放历史、再由适配器写成私有格式。失败编码在流里，以 stopReason 为 error 或 aborted 的助手消息结束。",
    cost: "换模型会丢掉原模型的 thinking 块；回调和监听器自己抛错不走这条流。",
    layers: ["ai"],
    chapter: "providers",
    chapterName: "04 模型适配",
  },
  "4": {
    title: "历史变长，还想回头重来",
    naive: "历史是内存里一个可改写的数组：回退就截断，压缩就替换，省略就删除，事后说不清模型当时看到了什么。",
    answer: "AgentSession 把会话存成只追加的树：entry 带 id 和父 id，移动 leaf 就是分叉；省略和压缩都是新记录，模型看到的是按当前路径算出的投影。",
    cost: "工作区不在树里，文件不会随会话回退；摘要有损，细节只能回原始 entry 查。",
    layers: ["session"],
    chapter: "sessions",
    chapterName: "05 会话树",
  },
  "5": {
    title: "命令有副作用，团队还想加能力",
    naive: "在 agent 进程里做一层权限：弹框、按前缀放行。它拦得住模型的调用，拦不住同进程里的扩展和子进程。",
    answer: "Pi 不内建权限，默认以启动用户的身份运行，真正的边界交给容器、虚拟机或沙箱。能力从外面装进来：工具、Skill、钩子、MCP；权限策略也可以写成挂在 tool_call 上的扩展。",
    cost: "安全是使用者的事；点了信任的项目扩展，等于在你机器上运行别人的代码。",
    layers: ["ext", "host"],
    chapter: "extensions",
    chapterName: "06 扩展与边界",
  },
  "6": {
    title: "换一个界面接入，或者进程重启后接着跑",
    naive: "看到循环结束或屏幕不动就当作完成；重启后把请求原样再提交一次。",
    answer: "所有入口驱动同一个 AgentSession，终端界面只是差分投影。结束要等 agent_settled；需要跨重启的任务交给 Pi Durable，同一个 requestId 找回原来那次提交。",
    cost: "客户端要多读一段事件流，不能在第一个 agent_end 就断开。",
    layers: ["shells", "session"],
    chapter: "protocol",
    chapterName: "07 外壳与结算",
  },
  "7": {
    title: "失败了要重试",
    naive: "看到错误就退避重试，429、配额用尽、上下文溢出一视同仁，几种重试叠成风暴。",
    answer: "每类失败只有一条出路：工具错误交回模型，瞬态错误按预算退避，溢出压缩后只重试一次，配额和账单错误即使是 429 也交回用户。",
    cost: "分类靠错误文本匹配，不认识的错误一律交给人，宁可停也不盲重试。",
    layers: ["session", "ai"],
    chapter: "practice",
    chapterName: "08 失败与全貌",
  },
};

export function initPiOverview(root: HTMLElement | null): void {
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
      g.classList.toggle("is-lit", fault.layers.includes(g.dataset.ovLayer ?? "")),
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
    if (status) status.textContent = `fault ${id} / 7`;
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

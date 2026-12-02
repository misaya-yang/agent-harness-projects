/* Codex 课程第一章：最小循环的故障点 × Codex 分层全局图。
 * 点击左侧故障点（或下方按钮），右侧点亮负责接住它的层，并给出对应章节。纯点击驱动。 */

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
    naive: "模型这一步没调工具就算结束；用户补的话要么丢掉，要么硬塞进正在进行的请求。",
    answer: "内核每次采样后算一条续跑等式：模型要跟进，或队列里还有输入，就再采样一次。插话排进队列，带着 expectedTurnId 核对回合，在下一个采样边界生效。",
    cost: "插话最快也要等到下一个采样边界，客户端要分清受理、被看到和回合终态。",
    layers: ["loop", "server"],
    chapter: "loop",
    chapterName: "02 回合循环",
  },
  "2": {
    title: "历史越来越长",
    naive: "一个 messages 数组既当请求输入又当存档。删旧消息省 token，就等于改写了存档。",
    answer: "两份账：每个 Thread 一本只追加的 rollout 记录发生过的一切；活跃历史是可截断、可被检查点替换的工作集，只有它进入模型请求。",
    cost: "界面看得到的，模型不一定看得到；截断、压缩、恢复的规则都要分别正确。",
    layers: ["context", "rollout"],
    chapter: "context",
    chapterName: "03 两份账",
  },
  "3": {
    title: "命令有真实副作用",
    naive: "提示词里叮嘱模型谨慎，执行前弹一个确认框，拦的是模型说要做什么。",
    answer: "三根独立的轴：命令规则判断该不该做，审批策略判断能不能问人，权限画像加操作系统沙箱决定命令实际碰得到什么。",
    cost: "一次拒绝要先查来自哪根轴；部分工具链在受限沙箱里需要额外放行。",
    layers: ["host"],
    chapter: "safety",
    chapterName: "04 安全三轴",
  },
  "4": {
    title: "工具多了，还要并行",
    naive: "注册的工具全部塞进请求，谁先跑完就先写回，历史随完成时间变化。",
    answer: "每一步只公布这一步可见的工具，其余可以等模型搜索时再公布；并行执行，但结果按调用顺序回填，用 call ID 配对。",
    cost: "模型多了一步搜索；慢工具会让排在它后面的结果等着进入历史。",
    layers: ["tools"],
    chapter: "tools",
    chapterName: "05 工具公布",
  },
  "5": {
    title: "换一个界面接入",
    naive: "把 agent 逻辑写进 CLI 或插件里，换一个界面就重写一遍，行为慢慢漂移。",
    answer: "所有 agent 语义都在 Core。App Server 把它包成双向 JSON-RPC，需要人拍板时由服务端反向请求客户端。CLI、IDE、桌面、SDK、exec 都只是外壳。",
    cost: "多一跳协议，客户端要按运行版本的 schema 处理字段与能力协商。",
    layers: ["clients", "server"],
    chapter: "platform",
    chapterName: "06 一核多壳",
  },
  "6": {
    title: "要加能力，要分身",
    naive: "规则、流程、外部连接都写进提示词；子代理复制全部上下文和全部权限。",
    answer: "告诉模型用 AGENTS.md 和 Skill，连接外部用 MCP，强制执行交给权限与沙箱。子代理是一次工具调用，有自己的 Thread，权限只能继承或收紧。",
    cost: "要先分清一件事属于告诉、连接还是强制；子代理拿不到父代理的推理过程，交接要写清楚。",
    layers: ["agents", "host"],
    chapter: "customization",
    chapterName: "07 扩展与子代理",
  },
  "7": {
    title: "失败了要重试",
    naive: "流断了就把刚才的请求原样再发一遍，模型不知道工具已经执行过。",
    answer: "重试从当前活跃历史重建请求，已经写进历史的工具结果会被模型看到；发请求前补齐缺失回执、清掉孤儿输出。",
    cost: "历史不知道外部世界发生了什么，外部动作的幂等仍要工具自己保证。",
    layers: ["loop", "rollout"],
    chapter: "practice",
    chapterName: "08 失败与全貌",
  },
};

export function initCodexOverview(root: HTMLElement | null): void {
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

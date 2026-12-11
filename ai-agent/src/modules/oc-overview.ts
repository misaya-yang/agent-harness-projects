/* OpenCode 课程第一章：最小循环的故障点 × OpenCode 分层全局图。
 * 点击左侧故障点（或下方按钮），右侧点亮负责接住它的部分，并给出对应章节。纯点击驱动。 */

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
    title: "新输入什么时候生效",
    naive: "新输入直接 push 进 messages 数组。模型正在流式输出或工具跑到一半时，历史被改写；进程一死，没处理的输入也跟着没了。",
    answer: "所有输入先写进持久的收件箱，接口只负责受理。Runner 走到 Step 边界时，才在同一个事务里删掉收件箱这一行、写入消息。用户输入、子代理报告、手动压缩共用一套交付规则。",
    cost: "受理成功不等于模型看到；插话最快也要等当前 Step 连同工具一起结算。",
    layers: ["inbox", "runner"],
    chapter: "loop",
    chapterName: "02 收件箱",
  },
  "2": {
    title: "换个界面看，或者断线了",
    naive: "状态活在界面进程的内存里。第二个界面加入不了，断线后只能指望服务把错过的事件全部重发。",
    answer: "会话跑在服务里，TUI、Web、opencode run、ACP、桌面都只是客户端。每个持久事件和它的投影在同一个事务里提交，重连的客户端读投影就能恢复，不需要重放事件。",
    cost: "同一进程能从消息查询补回当前文字，跨进程要查已持久的文本终态。默认不保留原始事件正文。",
    layers: ["clients", "server", "db"],
    chapter: "server",
    chapterName: "03 服务与投影",
  },
  "3": {
    title: "工具多了，模型也不一样",
    naive: "注册了就全部发给模型，权限只在执行时检查。所有模型拿同一套编辑工具，被整体禁止的工具也照样出现。",
    answer: "每个 Step 前截取一份工具快照：按模型挑编辑工具，整类被拒绝的工具直接拿掉，Code Mode 开着时一部分工具收进 execute 的目录。路径级规则留到调用现场再断言。",
    cost: "模型说“没有某个工具”时要查这一步的快照，而不是配置文件。",
    layers: ["tools", "ai"],
    chapter: "tools",
    chapterName: "04 工具快照",
  },
  "4": {
    title: "副作用要有人批准",
    naive: "一个确认框，再记住用户点过的“总是允许”。保存的点击会悄悄绕过后来加的策略，拒绝也只有一种。",
    answer: "配置规则先裁决，任一资源命中配置 deny 就整次拒绝，保存的批准根本不读；仍要询问时，工具挂在一个进程内的 Deferred 上等答复。带理由的拒绝交给模型改正，不带理由的拒绝叫停这一步。",
    cost: "always 只对带可保存资源的请求生效；待批项在进程内，审批也不是隔离。",
    layers: ["perm"],
    chapter: "permission",
    chapterName: "05 审批",
  },
  "5": {
    title: "历史越来越长，还要换模型",
    naive: "每步重拼完整 system，改一行规则整个前缀都变；压缩时把旧消息改写成摘要、删掉原文。",
    answer: "指令基线按共享程度排好就不动，规则变化作为一条冻结文本的更新写进历史。压缩只是消息流里的标记，原文都在；原生窗口受模型身份和已知凭据约束。无法复用时，退回更早的标记。",
    cost: "规则更新在下次压缩前以增量出现；换模型后这一步的输入可能突然变长。",
    layers: ["context", "db"],
    chapter: "system",
    chapterName: "06 上下文",
  },
  "6": {
    title: "要分身并行",
    naive: "父代理阻塞等子代理，或者子代理完成时直接把结果塞进父的历史。前者浪费时间，后者打断父 Step，进程中途一死结果就丢了。",
    answer: "子代理是另一个 Session。任务写进子收件箱，交给后台 Job，父立刻拿到 child ID。子任务结算时，待发报告与结算同一事务提交，再用稳定的通知 ID 写进父收件箱。",
    cost: "child ID 只是凭证；结果最早在父的下一个 Step 边界进入历史。",
    layers: ["jobs", "inbox"],
    chapter: "subagent",
    chapterName: "07 子代理",
  },
  "7": {
    title: "进程被杀，回合跑到一半",
    naive: "所有状态都在进程内存里，进程一死，跑到一半的回合和它的工具调用一起消失。",
    answer: "执行开始时，一条执行 claim 和开始事件同一事务写入，只有终态才释放。托管服务确认旧进程退出后，再按持久计数处理未结算的执行。全量 Code Mode 可从兼容快照接回已有工具，其他残留调用走中断收尾。",
    cost: "恢复是至少一次的，外部副作用不重复要靠工具自己的幂等。",
    layers: ["db", "runner"],
    chapter: "practice",
    chapterName: "08 失败与全貌",
  },
};

export function initOcOverview(root: HTMLElement | null): void {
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

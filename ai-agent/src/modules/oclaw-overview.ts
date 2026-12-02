/* OpenClaw 课程第一章：常驻助理的八个故障点 × OpenClaw 结构全局图。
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
    title: "好几个入口，同一个会话",
    naive: "每个通道的消息处理函数各跑一轮 agent，几轮同时读写同一段历史；终端一退出，它那一轮的记录也没了。",
    answer: "一台主机一个常驻 Gateway，打开所有通道，客户端只是投影。同一会话的输入都进同一个 mailbox，一次只放行一轮，换运行时也开不出第二个并发回合。",
    cost: "一个很长的回合会挡住这个会话后面的普通输入；Gateway 本身成了所有状态的落脚点。",
    layers: ["clients", "mailbox"],
    chapter: "gateway",
    chapterName: "02 常驻网关",
  },
  "2": {
    title: "没人说话时也要干活",
    naive: "进程只会回话；定时任务另起一个 cron 进程，自己拼上下文，和聊天里的助理是两个“人”。",
    answer: "助理默认睡着，只有事件能发起运行：通道消息、到点的 Automations 作业、等会话空闲的巡检、恢复输入和子代理完成。tick 和常驻意图都不是闹钟。",
    cost: "“它今天没干活”要先查有没有事件到达、作业开没开、是不是在等会话空闲。",
    layers: ["scheduler", "mailbox"],
    chapter: "wake",
    chapterName: "02 常驻网关 · 唤醒",
  },
  "3": {
    title: "什么时候再来一次",
    naive: "一个 maxTurns 同时管工具推进、失败重试和换模型，三种“再来一次”挤在一个计数里；插话没地方放。",
    answer: "三层循环各管一个继续键：turn 层读工具结果，logical prompt 层在 agent_end 后做收束裁决，attempt 层换凭证或换模型。被插话跳过的调用也补一条结果。",
    cost: "排查“多跑了一轮”要先定层；插话最快也要等到下一个检查点。",
    layers: ["attempt", "prompt", "turn"],
    chapter: "loop-stack",
    chapterName: "03 三层循环",
  },
  "4": {
    title: "进程半夜重启了",
    naive: "进度在内存里，重启就清零；工具先执行、记录后写，死在中间的副作用没有任何痕迹。",
    answer: "转录是持久的事件树，先登记写入者、先提交调用记录，再让副作用发生。重启后根会话收到一条“先核对现场”的恢复输入，排队消息按原顺序重新投递。",
    cost: "写入路径更长；缺回执的动作要由醒来的助理去核对，外部动作的幂等仍靠工具自己。",
    layers: ["store", "mailbox"],
    chapter: "state",
    chapterName: "04 证据落盘",
  },
  "5": {
    title: "对话越积越长，旧事实不能丢",
    naive: "历史整段发给模型，满了就删最早的；想跨会话记住就把旧对话也拼进来，前缀每次都变，缓存永远不命中。",
    answer: "缓存、压缩、重放、记忆是四件事：稳定前缀放前面，压缩只换模型视图且切点不拆工具对，重放读已提交事件，长期事实按需检索。",
    cost: "“它忘了”要先问是哪一件出了问题；压缩要花一次摘要的钱，也会丢中间细节。",
    layers: ["prompt", "store"],
    chapter: "memory",
    chapterName: "05 四种记忆",
  },
  "6": {
    title: "命令和消息都是真的",
    naive: "按命令第一个词做白名单，再弹一次窗问人；批准之后到执行之前发生了什么，没人管。",
    answer: "沙箱配置守卫、路径检查、宿主执行策略、受管网络各守一个入口；审批前绑定解析出的可执行文件，执行前再核对一次。",
    cost: "一次“被拒”要先查是哪一道；严格内联检查会让 python -c 这类写法每次都要人批。",
    layers: ["approval", "host"],
    chapter: "approval",
    chapterName: "06 四道防线",
  },
  "7": {
    title: "派出去的子代理，结果谁来接",
    naive: "把子代理当成阻塞调用；改成异步后，父会话在忙、在睡或刚重启，“谁接”和“接没接到”都没有记录。",
    answer: "accepted、终态、认领捕获、等待投递、提交进父转录、登记 consumed，一站一站记账。没被提交的结果一直欠着，提交过的绝不重投。",
    cost: "“完成”被拆成好几个状态，排查时要逐站查；并发上限不是 token 预算。",
    layers: ["subagents", "mailbox"],
    chapter: "soul",
    chapterName: "07 子代理回执",
  },
  "8": {
    title: "失败了要重试",
    naive: "失败就重来，会话、attempt、凭证轮换层层放大；已经发出的回复，重试后又发一遍。",
    answer: "先分流，再问副作用证据和预算主人。外层 attempt 上限按候选凭证数定在 32 到 160 之间；已确认送达的最终回复在重试之间仍算完成证据。",
    cost: "预算分在好几本账上，一次“越来越贵”要先分清是哪一本在扣。",
    layers: ["attempt", "store"],
    chapter: "budget",
    chapterName: "08 失败与全貌",
  },
};

export function initOclawOverview(root: HTMLElement | null): void {
  if (!root) return;
  const title = root.querySelector<HTMLElement>("[data-ov-title]");
  const naive = root.querySelector<HTMLElement>("[data-ov-naive]");
  const answer = root.querySelector<HTMLElement>("[data-ov-answer]");
  const cost = root.querySelector<HTMLElement>("[data-ov-cost]");
  const link = root.querySelector<HTMLAnchorElement>("[data-ov-link]");
  const status = root.querySelector<HTMLElement>("[data-status]");
  const total = Object.keys(FAULTS).length;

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
    if (status) status.textContent = `fault ${id} / ${total}`;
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

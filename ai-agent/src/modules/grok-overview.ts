/* Grok Build 课程第一章：最小循环的故障点 × Grok Build 分层全局图。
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
    title: "谁宣布这一轮结束",
    naive: "模型这一步没调工具就算结束；按了取消之后，路上的旧结果回来照样写进历史。",
    answer: "会话由单写者 actor 串行裁决，终态分四类：只有自然完成会触发 Stop hook，步数耗尽和原地打转直接返回，不进续跑判断。每次采样带一张可撤销的归属凭证，取消之后迟到的结果连同用量一起丢弃。",
    cost: "结束权完全在宿主，客户端必须等终态事件，不能把模型最后一段文字当成完成。",
    layers: ["session", "chat"],
    chapter: "turn",
    chapterName: "02 会话裁决",
  },
  "2": {
    title: "一批工具，其中一个被拒",
    naive: "要么全部串行慢慢跑，要么全部并发；被拒的调用不留结果，下一次请求的历史缺了一块。",
    answer: "准备阶段按顺序过 hook、规则和审批，执行阶段并行，同一路径涉及写入时批内加锁。用户拒绝会取消后面还没准备的调用，规则拒绝只影响这一条。每个调用都有一条结果。",
    cost: "审批弹窗只能一个接一个出现；锁只覆盖能从参数里解析出路径的调用。",
    layers: ["tools"],
    chapter: "tools",
    chapterName: "03 工具批次",
  },
  "3": {
    title: "工具说成功，文件却没变",
    naive: "把工具返回的 success 或模型的“已经改好了”直接当成事实。",
    answer: "文件、进程和 VCS 的副作用都归 Workspace 管，本机和远端走同一个窄接口。后台命令只返回任务句柄，完成要拿句柄另查；回退可以只回文件、只回对话或一起回。",
    cost: "证据要逐层去取：句柄、退出状态、实际 diff，每一层只证明一件事。",
    layers: ["workspace"],
    chapter: "workspace",
    chapterName: "04 副作用证据",
  },
  "4": {
    title: "命令碰到了不该碰的东西",
    naive: "执行前弹一个确认框，用户点了允许就放行。",
    answer: "审批回答“这一次允许吗”，OS 沙箱回答“这个进程最多能碰什么”。沙箱在启动时施加到整个 grok 进程，不可回收，会话恢复时也不能换。",
    cost: "沙箱默认关闭；子进程断网只在 Linux 生效；开了沙箱就不再借用共享的 leader 进程。",
    layers: ["sandbox"],
    chapter: "safety",
    chapterName: "05 两道门",
  },
  "5": {
    title: "断线、写一半、历史越来越长",
    naive: "一个 messages 数组既当存档又当请求；写失败了就再写一次。",
    answer: "updates.jsonl 只追加，是唯一的事实依据，对话缓存能从它重建。关键写入返回三态：没写、写了但同步失败、不确定。压缩用摘要替换旧历史，再逐字放回规则和最近的请求，重新生成运行态。",
    cost: "回退和压缩都不删日志行；跨压缩点回退时，要把整本事件日志重放一遍。",
    layers: ["store", "chat"],
    chapter: "sessions",
    chapterName: "06 可恢复会话",
  },
  "6": {
    title: "要分身，要接多个界面",
    naive: "子代理像函数一样返回结果；每个终端、IDE 各自起一份 agent。",
    answer: "子代理是完整的子会话，由单写者协调 actor 管理整棵任务树，完成是一条事件，要过唤醒闸门。多个客户端可以共用本机一个 leader，只许新版本替换旧版本。",
    cost: "并发子代理默认最多 32 个，超出的排队；要求隔离工作树却创建失败时，会退回共享工作区继续；唤醒判定通过后，仍要等完成提示写入父会话。",
    layers: ["coord", "carriers"],
    chapter: "agents",
    chapterName: "07 子代理与承载",
  },
  "7": {
    title: "模型请求失败了",
    naive: "看到报错就把请求原样重发，或者统一压缩一遍。",
    answer: "先分类：请求体字节太大就剥图重试，token 超窗交回会话压缩，限流按服务端给的秒数等待，看不懂的错误不做有损恢复。每种恢复各有自己的预算。",
    cost: "剥图和压缩都会丢信息，所以只在证据明确时才做。",
    layers: ["session", "store"],
    chapter: "practice",
    chapterName: "08 失败与全貌",
  },
};

export function initGrokOverview(root: HTMLElement | null): void {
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

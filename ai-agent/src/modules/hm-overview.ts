/* Hermes 课程第一章：最小循环的八个故障点 × Hermes 的组成全局图。
 * 点击左侧故障点（或下方按钮），右侧点亮接住它的部分，并给出对应章节。纯点击驱动。 */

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
    title: "回合归谁，中途的话交给谁",
    naive: "谁加载了会话谁就跑、谁就写回；两个进程同时写，后写的覆盖先写的。插话只有“打断”或“排队”一种处理。",
    answer: "回合开始前先在 state.db 里拿租约，同一会话同一时刻只有一个进程在写。在途消息按意图走 steer、redirect、interrupt、queue 四条通道。",
    cost: "第二个入口要等租约；同一句话算补充还是换目标，要由宿主和用户判断。",
    layers: ["loop", "authority"],
    chapter: "loop",
    chapterName: "02 回合主人",
  },
  "2": {
    title: "工具执行到一半进程被杀",
    naive: "历史里只剩一个没有结果的调用。删掉它，模型不知道世界变了；留着，模型会再调一次。",
    answer: "执行前先把调用块写进 state.db，写不进就不执行。恢复时没有回执的调用按副作用分流：只读的丢掉，其余补 UNKNOWN。",
    cost: "每轮工具执行前多一次同步写库；恢复回合要先花一步核实外部状态。",
    layers: ["store", "loop"],
    chapter: "state",
    chapterName: "03 先记账",
  },
  "3": {
    title: "一批调用，有坏的、有冲突的、还要落到某台机器",
    naive: "有一个非法就整批拒绝，或者全部并行；结果多大都原样塞回去；命令默认就在本机跑。",
    answer: "坏调用只换来自己的失败结果；按真实路径切段，语义等同串行。大结果溢写成预览，外部结果加不可信边界。terminal 常见后端可配置，用户设备则由任务显式绑定。",
    cost: "作用域说不清的工具会成为屏障；隔离强度随后端配置变化，要逐层核对。",
    layers: ["tools", "backends"],
    chapter: "tools",
    chapterName: "04 工具批",
  },
  "4": {
    title: "会话越长越贵",
    naive: "每轮重建系统提示，把时间、记忆、插件上下文都写进去，前缀缓存每轮失效。",
    answer: "系统提示分 stable、context、volatile 三层，整个会话字节不变；中途内容走用户消息或工具结果。压缩是唯一允许的缓存断点，按事务提交。",
    cost: "新信息总是晚一步进入提示；压缩之后第一轮要按全价重发前缀。",
    layers: ["context"],
    chapter: "compaction",
    chapterName: "05 缓存前缀",
  },
  "5": {
    title: "想学习，但不能拖慢回答",
    naive: "每隔几轮在回答之前同步总结经验，再把新记忆写进系统提示。",
    answer: "记忆按用户回合、技能按迭代计数，到期后在回合收尾派发，后台按快照运行，前台优先。写进磁盘的经验等下一次提示重建才生效。",
    cost: "经验滞后一个会话；技能越积越多，索引和写入审批都要治理。",
    layers: ["background", "context"],
    chapter: "learning",
    chapterName: "06 后台学习",
  },
  "6": {
    title: "终端、桌面、消息平台指向同一个会话",
    naive: "每个界面各写一套“问模型、跑工具”的循环；审批谁先回答算谁的。",
    answer: "宿主都是共享网关的会话客户端，会话、提交、订阅和执行归 SessionAuthority。审批要对上执行世代和 prompt id 才生效。",
    cost: "多一跳协议；客户端要处理 ticket、订阅、重连和编号核对。",
    layers: ["hosts", "authority"],
    chapter: "gateway",
    chapterName: "07 一权威多窗",
  },
  "7": {
    title: "后台结果回来时，主会话正在说话",
    naive: "结果一到就插进当前对话，夹在工具调用和它的结果之间；子代理把整段转录带回来。",
    answer: "后台结果进耐久完成队列，会话空闲时作为新回合出现；cron 在自己的会话里跑。子代理只带回摘要和可核验的句柄。",
    cost: "父会话一直忙，结果就一直排队；细节要按句柄回头去查。",
    layers: ["background", "authority"],
    chapter: "cron",
    chapterName: "08 异步回流",
  },
  "8": {
    title: "provider 报错，要重试",
    naive: "遇到 429 就等一会儿再发；SDK 和应用各重试一遍，次数相乘。",
    answer: "先把异常归成失败原因，再由原因选动作：退避、轮换凭据、切备用模型或去压缩。主客户端的重试只有 Hermes 一个主人。",
    cost: "分类表要随 provider 一起维护；分不清的错误只能保守地退避重试。",
    layers: ["transport"],
    chapter: "transports",
    chapterName: "09 失败与全貌",
  },
};

export function initHermesOverview(root: HTMLElement | null): void {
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

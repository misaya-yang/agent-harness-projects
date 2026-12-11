/* OpenClaw 课程第七章：子代理完成投递走查。
 * 八个站点从 accepted 走到回复用户；每个场景点亮结果停在哪一站、记下了什么事实。纯点击驱动。 */

interface Scenario {
  title: string;
  body: string;
  fact: string;
  done: number;
  now: number;
  warn?: boolean;
}

const SCENARIOS: Record<string, Scenario> = {
  early: {
    title: "收到 accepted 就宣布完成",
    body: "accepted 只说明子会话的启动请求被接受、子代理有了自己的持久会话。此刻它可能还在准备，什么结果都没有。父代理在这一站就对用户说“已完成”，等于把收据当成了货。",
    fact: "spawn 返回 accepted · 子会话已创建 · 还没有任何结果",
    done: 0,
    now: 1,
    warn: true,
  },
  normal: {
    title: "父会话空闲，一路送达",
    body: "子代理进入终态，终态被认领，捕获一份有界的结果。父会话空闲，于是开启一轮新的完成输入：先把结果提交进父转录，再调用模型，提交那一刻登记 consumed。父会话之后给用户的回复，另有自己的送达结果。",
    fact: "requesterDelivery.state = consumed · 出站回复另记送达",
    done: 8,
    now: 0,
  },
  busy: {
    title: "父会话正忙",
    body: "结果到了，父会话却在处理你的另一条消息。投递记录停在 waiting，并记下挡住 mailbox 的那一轮。只要那一轮还属于活着的父会话，等待不会因为超时被丢弃；它结束或让出之后，完成投递恢复。正在跑的父回合也可以在就绪后以插话的方式接收。",
    fact: "state = waiting · blockingRunId = 挡住 mailbox 的那一轮",
    done: 4,
    now: 5,
  },
  cancelled: {
    title: "投递在父回合准入前被取消",
    body: "这次唤醒无法执行，Gateway 直接把子任务终态写入父转录一次，供下一次模型调用读取。父会话空闲时，控制台另有一条系统提示。对照“父会话正忙”，那种只是等待接收，释放邮箱后会走正常投递。",
    fact: "父转录有一条模型可见的状态记录 · Gateway 日志可查回写",
    done: 5,
    now: 6,
    warn: true,
  },
  restart: {
    title: "投递途中 Gateway 重启",
    body: "已提交的结果由恢复后的父回合直接从父转录读取。尚未提交的待投结果先重新核验派生时保存的来源、父会话身份和当前权限，合格后再准入。原授权已失效时结算该投递，并按保留策略提示。",
    fact: "已提交的只追加一次 · 待投递先重新核对来源与权限",
    done: 4,
    now: 5,
  },
  fallback: {
    title: "父回合启动后失败，送达待查",
    body: "子任务结果已提交并登记 consumed。父回合已经启动才失败，可能已向通道发过回复，因此运行时不会自动追加兜底回复。要确认用户是否收到，应核对出站回执。",
    fact: "父转录已登记消费 · 出站结果独立核对",
    done: 7,
    now: 8,
    warn: true,
  },
};

export function initOclawAnnounce(root: HTMLElement | null): void {
  if (!root) return;
  const title = root.querySelector<HTMLElement>("[data-an-title]");
  const body = root.querySelector<HTMLElement>("[data-an-body]");
  const fact = root.querySelector<HTMLElement>("[data-an-fact]");
  const status = root.querySelector<HTMLElement>("[data-status]");
  const stations = Array.from(root.querySelectorAll<SVGGElement>("[data-an-station]"));

  const select = (key: string): void => {
    const scenario = SCENARIOS[key];
    if (!scenario) return;
    stations.forEach((g) => {
      const no = Number(g.dataset.anStation);
      g.classList.toggle("is-done", no <= scenario.done);
      g.classList.toggle("is-now", no === scenario.now);
      g.classList.toggle("is-warn", no === scenario.now && scenario.warn === true);
    });
    root.querySelectorAll<HTMLButtonElement>("button[data-an-scen]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.anScen === key)),
    );
    if (title) title.textContent = scenario.title;
    if (body) body.textContent = scenario.body;
    if (fact) fact.textContent = scenario.fact;
    const where = scenario.now || scenario.done;
    if (status) status.textContent = `station ${where} / ${stations.length}`;
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-an-scen]");
    if (button?.dataset.anScen) select(button.dataset.anScen);
  });
}

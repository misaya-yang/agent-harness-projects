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
    title: "投递前被取消、worker 超时",
    body: "这类可重试的拒绝不会让结果消失：这次唤醒带着最后一次错误继续挂起，由清扫器再次唤醒，没有次数上限。只有永久拒绝才停止自动投递，并记下一条可见的失败通知。",
    fact: "没有被任何一轮提交的结果一直“欠着”",
    done: 4,
    now: 5,
    warn: true,
  },
  restart: {
    title: "投递途中 Gateway 重启",
    body: "已经提交进父转录的结果不会被重放，下一轮直接从转录里读它；还没提交的完成继续欠着，恢复后再安排投递。被重启打断、无法恢复或交付的子代理，会给父会话留一条写明子会话和运行的失败通知，方便重新派生。",
    fact: "已提交的只追加一次 · 未提交的恢复后再投",
    done: 4,
    now: 5,
  },
  fallback: {
    title: "父回合在回复用户之前失败",
    body: "结果已经提交、登记了 consumed，可这一轮欠用户一个可见回复，却在回答前失败了，比如供应商不可用。OpenClaw 会把保存的子代理结果追加为可见的兜底回复，再结算投递。已经提交过的模型输入不会再发一遍。",
    fact: "consumed ≠ 用户已收到 · 兜底回复由已保存的结果生成",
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

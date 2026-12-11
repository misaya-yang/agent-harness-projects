/* Grok Build 课程第三章：一批三个工具调用，第二个的结局由你选。
 * 准备、执行、回填三列由脚本改写，SVG 结构写在页面标记里。纯点击驱动。 */

type CellTone = "ok" | "ask" | "deny" | "skip" | "run" | "idle";
interface Cell { text: string; tone: CellTone }
interface Outcome {
  prep: [Cell, Cell, Cell];
  exec: [Cell, Cell, Cell];
  result: [Cell, Cell, Cell];
  lock: boolean;
  next: string;
  status: string;
  caption: string;
}

const OUTCOMES: Record<string, Outcome> = {
  allow: {
    prep: [
      { text: "内置只读，直接通过", tone: "ok" },
      { text: "弹窗，你点了允许", tone: "ok" },
      { text: "弹窗，你点了允许", tone: "ok" },
    ],
    exec: [
      { text: "读配置 · 须取锁", tone: "run" },
      { text: "写配置 · 须取锁", tone: "run" },
      { text: "跑测试 · 不取锁", tone: "run" },
    ],
    result: [
      { text: "文件内容", tone: "ok" },
      { text: "补丁结果", tone: "ok" },
      { text: "测试输出", tone: "ok" },
    ],
    lock: true,
    next: "三条结果按完成顺序回来，按 call ID 配对，模型继续采样。",
    status: "全部获准",
    caption: "①的 ./app.toml 和②的 app.toml 归到同一把锁。③的命令参数不提供配置路径，所以测试可能先读到旧配置。要验证补丁，等②写完再单独跑③。",
  },
  reject: {
    prep: [
      { text: "内置只读，直接通过", tone: "ok" },
      { text: "弹窗，你点了拒绝", tone: "deny" },
      { text: "不再准备，直接取消", tone: "skip" },
    ],
    exec: [
      { text: "读 app.toml", tone: "run" },
      { text: "未执行", tone: "idle" },
      { text: "未执行", tone: "idle" },
    ],
    result: [
      { text: "文件内容", tone: "ok" },
      { text: "被你拒绝的说明", tone: "deny" },
      { text: "因前面被拒而取消", tone: "skip" },
    ],
    lock: false,
    next: "已获准的①照常执行；这一轮随后以“权限被拒”结束，交还给你。",
    status: "用户拒绝",
    caption: "你的拒绝表达的是“先停一下”。还没准备的③不再弹窗，直接拿到取消结果；已经获准的①不受影响。",
  },
  policy: {
    prep: [
      { text: "内置只读，直接通过", tone: "ok" },
      { text: "deny 规则命中", tone: "deny" },
      { text: "弹窗，你点了允许", tone: "ok" },
    ],
    exec: [
      { text: "读 app.toml", tone: "run" },
      { text: "未执行", tone: "idle" },
      { text: "跑测试 · 同时开跑", tone: "run" },
    ],
    result: [
      { text: "文件内容", tone: "ok" },
      { text: "未执行：规则原因", tone: "deny" },
      { text: "测试输出", tone: "ok" },
    ],
    lock: false,
    next: "规则拒绝只影响这一条，原因作为结果交回模型，回合继续。",
    status: "规则拒绝",
    caption: "规则只知道②不合规，对同批其他调用没有意见，所以③照常准备。auto 模式下分类器的拦截也走这条路。",
  },
  followup: {
    prep: [
      { text: "内置只读，直接通过", tone: "ok" },
      { text: "弹窗，你改为留言", tone: "ask" },
      { text: "不再准备，直接取消", tone: "skip" },
    ],
    exec: [
      { text: "读 app.toml", tone: "run" },
      { text: "未执行", tone: "idle" },
      { text: "未执行", tone: "idle" },
    ],
    result: [
      { text: "文件内容", tone: "ok" },
      { text: "未执行，见你的留言", tone: "ask" },
      { text: "因你的留言而取消", tone: "skip" },
    ],
    lock: false,
    next: "你的话作为一条用户消息写进历史，回合继续，模型下一步先读它。",
    status: "改为留言",
    caption: "在弹窗里不批也不拒、直接说“换个做法”，后续调用同样取消，但回合不结束，模型带着你的话继续。",
  },
};

const TONE_CLASSES = ["is-ok", "is-ask", "is-deny", "is-skip", "is-run", "is-idle"];

export function initGrokBatch(root: HTMLElement | null): void {
  if (!root) return;
  const status = root.querySelector<HTMLElement>("[data-status]");
  const caption = root.querySelector<HTMLElement>("[data-batch-caption]");
  const next = root.querySelector<SVGTextElement>("[data-batch-next]");
  const lock = root.querySelector<SVGGElement>("[data-batch-lock]");

  const paint = (column: "prep" | "exec" | "result", cells: Cell[]): void => {
    cells.forEach((cell, index) => {
      const g = root.querySelector<SVGGElement>(`[data-cell="${column}-${index}"]`);
      if (!g) return;
      g.classList.remove(...TONE_CLASSES);
      g.classList.add(`is-${cell.tone}`);
      const label = g.querySelector("text");
      if (label) label.textContent = cell.text;
    });
  };

  const select = (key: string): void => {
    const outcome = OUTCOMES[key];
    if (!outcome) return;
    paint("prep", outcome.prep);
    paint("exec", outcome.exec);
    paint("result", outcome.result);
    lock?.classList.toggle("is-on", outcome.lock);
    if (next) next.textContent = `回合接下来：${outcome.next}`;
    if (caption) caption.textContent = outcome.caption;
    if (status) status.textContent = outcome.status;
    root.querySelectorAll<HTMLButtonElement>("button[data-batch]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.batch === key)),
    );
  };

  root.querySelectorAll<HTMLButtonElement>("button[data-batch]").forEach((button) =>
    button.addEventListener("click", () => select(button.dataset.batch ?? "")),
  );
  select("allow");
}

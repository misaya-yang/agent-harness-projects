/* Grok Build 课程第七章：子代理完成后的唤醒闸门。
 * 七个条件依次排开，切换任意一个，SVG 标出第一个拦下唤醒的条件。纯点击驱动。 */

interface Gate {
  key: string;
  /** 条件满足（通过闸门）时的取值。 */
  pass: boolean;
  why: string;
}

const GATES: Gate[] = [
  { key: "background", pass: true, why: "前台子代理的结果直接作为工具结果交还父代理，本来就不需要唤醒。" },
  { key: "cancelled", pass: false, why: "被取消的子代理永远不唤醒：Ctrl+C 可能恰好把一个前台子代理转入后台，这时再唤醒，等于你刚叫停一切，模型又开口了。" },
  { key: "autowake", pass: true, why: "自动唤醒被配置关掉了，结果留在协调 actor 那里，等父代理自己来查。" },
  { key: "waited", pass: false, why: "父代理已经在阻塞等待，并且收下了这条结果，再唤醒一次就是重复投递。" },
  { key: "killed", pass: false, why: "这个子代理是被显式 kill 的，它的结果不该再把谁叫醒。" },
  { key: "goal", pass: false, why: "goal 循环正在驱动父会话，这时不额外插入一次唤醒。" },
  { key: "channel", pass: true, why: "父会话的命令通道已经关闭，注入无处可去。闸门把这一条算进判定，保证“将唤醒”的标记不会许下做不到的承诺。" },
];

const WAKE_TEXT = "七个条件全部满足：协调 actor 给父会话提交一条合成 prompt，父代理醒来读结果。";

export function initGrokWake(root: HTMLElement | null): void {
  if (!root) return;
  const state: Record<string, boolean> = {};
  const reset = (): void => {
    for (const gate of GATES) state[gate.key] = gate.pass;
  };
  reset();

  const status = root.querySelector<HTMLElement>("[data-status]");
  const caption = root.querySelector<HTMLElement>("[data-wake-caption]");
  const verdict = root.querySelector<SVGTextElement>("[data-wake-verdict]");
  const outBox = root.querySelector<SVGGElement>("[data-wake-out]");

  const render = (): void => {
    const blocker = GATES.find((gate) => state[gate.key] !== gate.pass);
    let blocked = false;
    GATES.forEach((gate, index) => {
      const g = root.querySelector<SVGGElement>(`[data-gate="${gate.key}"]`);
      const ok = state[gate.key] === gate.pass;
      const isBlocker = gate === blocker;
      if (g) {
        g.classList.toggle("is-pass", ok && !blocked);
        g.classList.toggle("is-block", isBlocker);
        g.classList.toggle("is-after", blocked);
        const mark = g.querySelector<SVGTextElement>("[data-gate-mark]");
        if (mark) mark.textContent = blocked ? "未检查" : ok ? "✓ 通过" : "✗ 拦下";
      }
      const edge = root.querySelector<SVGPathElement>(`[data-gate-edge="${index}"]`);
      edge?.classList.toggle("is-lit", !blocked && ok);
      if (isBlocker) blocked = true;
    });
    outBox?.classList.toggle("is-wake", !blocker);
    outBox?.classList.toggle("is-sleep", Boolean(blocker));
    if (verdict) verdict.textContent = blocker ? "不唤醒：结果留着，等父代理来查" : "唤醒父会话：提交一条合成 prompt";
    if (caption) caption.textContent = blocker ? blocker.why : WAKE_TEXT;
    if (status) status.textContent = blocker ? "wake gate · blocked" : "wake gate · wake";
    root.querySelectorAll<HTMLButtonElement>("button[data-wake-toggle]").forEach((button) => {
      const key = button.dataset.wakeToggle ?? "";
      const gate = GATES.find((candidate) => candidate.key === key);
      if (!gate) return;
      button.setAttribute("aria-pressed", String(state[key] !== gate.pass));
    });
  };

  root.querySelectorAll<HTMLButtonElement>("button[data-wake-toggle]").forEach((button) =>
    button.addEventListener("click", () => {
      const key = button.dataset.wakeToggle ?? "";
      if (!(key in state)) return;
      state[key] = !state[key];
      render();
    }),
  );
  root.querySelector<HTMLButtonElement>("button[data-wake-reset]")?.addEventListener("click", () => {
    reset();
    render();
  });
  render();
}

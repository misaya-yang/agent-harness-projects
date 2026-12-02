/* DeepSeek Harness 课程第五章：工具调度时间线。
 * 两个批次（A 慢 B 快 / 中间夹一个独占调用）× 两种写回方式（按完成顺序 / 按调用顺序提交）。
 * 纯点击驱动，SVG 由脚本重绘。 */

type Scene = "pair" | "barrier";
type Mode = "naive" | "dsh";

interface Call {
  key: string;
  label: string;
  note: string;
  parallel: boolean;
  duration: number;
}

interface Slot {
  call: Call;
  start: number;
  finish: number;
  commit: number;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const X0 = 168;
const UNIT = 34;
const TOP = 52;
const ROW = 44;

const SCENES: Record<Scene, { name: string; calls: Call[] }> = {
  pair: {
    name: "A 慢 · B 快",
    calls: [
      { key: "A", label: "A · read 大文件", note: "分类器 true", parallel: true, duration: 6 },
      { key: "B", label: "B · read 配置", note: "分类器 true", parallel: true, duration: 2 },
    ],
  },
  barrier: {
    name: "中间夹一个独占调用",
    calls: [
      { key: "A", label: "A · read 大文件", note: "分类器 true", parallel: true, duration: 6 },
      { key: "B", label: "B · read 配置", note: "分类器 true", parallel: true, duration: 2 },
      { key: "C", label: "C · bash 改文件", note: "无分类器 → 独占", parallel: false, duration: 3 },
      { key: "D", label: "D · read 结果", note: "分类器 true", parallel: true, duration: 1 },
    ],
  },
};

const CAPTIONS: Record<`${Scene}-${Mode}`, string> = {
  "pair-naive": "谁先跑完谁先写：B 在 t=2 先进历史，A 在 t=6 才进。换一台更快的磁盘，顺序可能就反过来，同样的调用留下不同的历史。",
  "pair-dsh": "A、B 一起跑，B 在 t=2 就完成了，但要等到 A 在 t=6 提交之后才提交。代价是 B 多等了 4 个单位，换来的是历史只取决于模型提出调用的顺序。",
  "barrier-naive": "全部同时派发：C 这条改文件的 Bash 和正在读文件的 A 同时在跑，A 读到的是改之前还是改之后，取决于运气。写回顺序是 D、B、C、A，和模型说的完全不同。",
  "barrier-dsh": "C 没有声明并发分类器，按独占处理，成为一道屏障：A、B 这组结束后它才开始，它结束后 D 才开始。四个结果按 A、B、C、D 提交，C 不会和任何调用重叠。",
};

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function schedule(calls: Call[], mode: Mode): Slot[] {
  if (mode === "naive") {
    return calls.map((call) => ({ call, start: 0, finish: call.duration, commit: call.duration }));
  }
  const slots: Slot[] = [];
  let clock = 0;
  let index = 0;
  while (index < calls.length) {
    const first = calls[index];
    if (!first) break;
    const group: Call[] = [first];
    if (first.parallel) {
      while (index + group.length < calls.length && calls[index + group.length]?.parallel && group.length < 10) {
        const next = calls[index + group.length];
        if (next) group.push(next);
      }
    }
    const start = clock;
    for (const call of group) slots.push({ call, start, finish: start + call.duration, commit: 0 });
    clock = Math.max(...group.map((call) => start + call.duration));
    index += group.length;
  }
  let previous = 0;
  for (const slot of slots) {
    slot.commit = Math.max(slot.finish, previous);
    previous = slot.commit;
  }
  return slots;
}

export function initDshOrder(root: HTMLElement | null): void {
  if (!root) return;
  const layer = root.querySelector<SVGGElement>("[data-order-layer]");
  const caption = root.querySelector<HTMLElement>("[data-order-caption]");
  const status = root.querySelector<HTMLElement>("[data-status]");
  if (!layer) return;

  let scene: Scene = "pair";
  let mode: Mode = "naive";

  const render = (): void => {
    layer.replaceChildren();
    const { calls, name } = SCENES[scene];
    const slots = schedule(calls, mode);
    const axisY = TOP + calls.length * ROW + 4;

    for (let t = 0; t <= 10; t += 1) {
      const x = X0 + t * UNIT;
      layer.append(el("line", { class: "od-grid", x1: x, y1: TOP - 8, x2: x, y2: axisY }));
      layer.append(el("text", { class: "od-tick", x: x - 3, y: axisY + 14 }, String(t)));
    }

    if (scene === "barrier" && mode === "naive") {
      const y = TOP - 4;
      layer.append(el("rect", { class: "od-clash", x: X0, y, width: 3 * UNIT, height: calls.length * ROW - 6, rx: 4 }));
      layer.append(el("text", { class: "od-clash-text", x: X0 + 3 * UNIT + 8, y: TOP + 3 * ROW + ROW - 12 }, "t=0–3：C 在改 A 正在读的文件"));
    }

    slots.forEach((slot) => {
      const row = calls.indexOf(slot.call);
      const y = TOP + row * ROW;
      layer.append(el("text", { class: "od-label", x: 16, y: y + 14 }, slot.call.label));
      layer.append(el("text", { class: "od-note", x: 16, y: y + 29 }, slot.call.note));
      layer.append(el("rect", {
        class: slot.call.parallel ? "od-run" : "od-run od-exclusive",
        x: X0 + slot.start * UNIT, y: y + 4, width: slot.call.duration * UNIT, height: 22, rx: 4,
      }));
      if (slot.commit > slot.finish) {
        layer.append(el("rect", { class: "od-wait", x: X0 + slot.finish * UNIT, y: y + 9, width: (slot.commit - slot.finish) * UNIT, height: 12, rx: 3 }));
      }
      layer.append(el("circle", { class: "od-commit", cx: X0 + slot.commit * UNIT, cy: y + 15, r: 5 }));
    });

    const ordered = [...slots].sort((a, b) => a.commit - b.commit || calls.indexOf(a.call) - calls.indexOf(b.call));
    layer.append(el("text", { class: "od-head", x: 548, y: 30 }, "写进日志的顺序"));
    ordered.forEach((slot, index) => {
      const y = TOP + index * ROW;
      layer.append(el("rect", { class: "od-entry", x: 548, y: y + 2, width: 160, height: 26, rx: 5 }));
      layer.append(el("text", { class: "od-entry-text", x: 560, y: y + 20 }, `${index + 1} · ${slot.call.key} 的结果`));
      layer.append(el("text", { class: "od-note", x: 664, y: y + 20 }, `t=${slot.commit}`));
    });

    const label = `${name} · ${mode === "naive" ? "按完成顺序写回" : "按调用顺序提交"}`;
    if (status) status.textContent = label;
    if (caption) caption.textContent = CAPTIONS[`${scene}-${mode}`];
    root.querySelectorAll<HTMLButtonElement>("button[data-od-scene]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.odScene === scene)));
    root.querySelectorAll<HTMLButtonElement>("button[data-od-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.odMode === mode)));
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-od-scene], button[data-od-mode]");
    if (!button) return;
    const nextScene = button.dataset.odScene;
    const nextMode = button.dataset.odMode;
    if (nextScene === "pair" || nextScene === "barrier") scene = nextScene;
    if (nextMode === "naive" || nextMode === "dsh") mode = nextMode;
    render();
  });

  render();
}

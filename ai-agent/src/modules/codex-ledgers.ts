/* Codex 课程第三章：两份账实验台。
 * 左列是只追加的 rollout（界面读它），右列是活跃历史（模型读它）。
 * 每个按钮做一件事：追加一轮、写入长输出、压缩、断线恢复。纯点击驱动，SVG 由脚本重绘。 */

type Kind = "user" | "model" | "tool" | "long" | "checkpoint" | "event";
interface Row { kind: Kind; text: string }

const SVG_NS = "http://www.w3.org/2000/svg";
const VISIBLE_ROWS = 7;
const ROW_H = 30;
const TOP = 74;

const CAPTION_IDLE = "先点“写入一条长输出”。同一条工具结果会同时写进两列，但写进右列的那一份不一样。";

function seed(): { rollout: Row[]; active: Row[] } {
  const base: Row[] = [
    { kind: "user", text: "用户：修复失败的 parse 测试" },
    { kind: "model", text: "模型：先改 parser.rs" },
    { kind: "tool", text: "工具：apply_patch ✓" },
  ];
  return { rollout: base.map((row) => ({ ...row })), active: base.map((row) => ({ ...row })) };
}

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initCodexLedgers(root: HTMLElement | null): void {
  if (!root) return;
  const layer = root.querySelector<SVGGElement>("[data-ledger-rows]");
  const caption = root.querySelector<HTMLElement>("[data-ledger-caption]");
  const status = root.querySelector<HTMLElement>("[data-status]");
  const counts = {
    rollout: root.querySelector<HTMLElement>("[data-count-rollout]"),
    active: root.querySelector<HTMLElement>("[data-count-active]"),
    checkpoint: root.querySelector<HTMLElement>("[data-count-checkpoint]"),
  };
  if (!layer) return;

  let { rollout, active } = seed();
  let checkpoint = 0;
  let turn = 1;
  let lit: "write" | "compact" | "resume" | "" = "";

  const column = (rows: Row[], x: number, side: "rollout" | "active"): void => {
    const hidden = Math.max(0, rows.length - VISIBLE_ROWS);
    const shown = rows.slice(hidden);
    if (hidden > 0) {
      layer.append(el("text", { x: x + 12, y: TOP - 8, class: "lg-more" }, `… 前面还有 ${hidden} 条`));
    }
    shown.forEach((row, index) => {
      const y = TOP + index * ROW_H;
      const isNew = index === shown.length - 1 && lit !== "";
      const g = el("g", { class: `lg-row lg-${row.kind}${isNew ? " is-new" : ""}`, "data-side": side });
      g.append(el("rect", { x, y, width: 238, height: ROW_H - 6, rx: 5 }));
      g.append(el("text", { x: x + 12, y: y + 16 }, row.text));
      layer.append(g);
    });
  };

  const render = (): void => {
    layer.replaceChildren();
    column(rollout, 114, "rollout");
    column(active, 408, "active");
    root.querySelectorAll<SVGElement>("[data-flow]").forEach((path) => {
      const flows = (path.dataset.flow ?? "").split(" ");
      path.classList.toggle("is-lit", lit !== "" && flows.includes(lit));
    });
    if (counts.rollout) counts.rollout.textContent = `${rollout.length} 条`;
    if (counts.active) counts.active.textContent = `${active.length} 条`;
    if (counts.checkpoint) counts.checkpoint.textContent = checkpoint ? `#${checkpoint}` : "无";
    if (status) status.textContent = `rollout ${rollout.length} · active ${active.length}`;
  };

  const say = (text: string): void => {
    if (caption) caption.textContent = text;
  };

  const actions: Record<string, () => void> = {
    turn: () => {
      turn += 1;
      const rows: Row[] = [
        { kind: "user", text: `用户：第 ${turn} 个追问` },
        { kind: "model", text: `模型：第 ${turn} 轮回复` },
      ];
      rollout.push(...rows.map((row) => ({ ...row })));
      active.push(...rows.map((row) => ({ ...row })));
      lit = "write";
      say("普通的一轮：同样的内容进两列。两列此刻看起来一样，区别要到长输出和压缩时才出现。");
    },
    long: () => {
      rollout.push({ kind: "long", text: "工具：npm test 全文 214 行" });
      active.push({ kind: "long", text: "工具：留头尾，截掉 180 行" });
      lit = "write";
      say("同一条工具结果，左边原样进账本，右边按预算截断、保留头尾并注明截了多少。界面读左边，所以你看得到全文；模型读右边。");
    },
    compact: () => {
      checkpoint += 1;
      rollout.push({ kind: "event", text: `事件：compaction #${checkpoint}` });
      const lastUser = [...active].reverse().find((row) => row.kind === "user");
      active = [{ kind: "checkpoint", text: `检查点 #${checkpoint}：此前工作的摘要` }];
      if (lastUser) active.push({ ...lastUser });
      lit = "compact";
      say(checkpoint > 1
        ? `第 ${checkpoint} 次压缩：新检查点替换了旧检查点，而不是叠在上面。左边只多了一行事件记录，一行都没删。`
        : "压缩不是改写账本。左边只追加了一行事件；右边整段换成“检查点 + 保留的近期输入”，之后的请求从这里出发。");
    },
    resume: () => {
      const index = rollout.map((row) => row.kind).lastIndexOf("event");
      const tail = index >= 0 ? rollout.length - index - 1 : rollout.length;
      lit = "resume";
      say(checkpoint
        ? `断线恢复：界面分页读回左边全部 ${rollout.length} 条；Core 只取最新检查点 #${checkpoint}，再重放它之后的 ${tail} 条，重建出右边的工作集。`
        : `断线恢复：界面分页读回左边全部 ${rollout.length} 条；还没有检查点，Core 从头重放账本重建工作集。先压缩一次再试，看差别。`);
    },
    reset: () => {
      ({ rollout, active } = seed());
      checkpoint = 0;
      turn = 1;
      lit = "";
      say(CAPTION_IDLE);
    },
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-ledger]");
    const action = button?.dataset.ledger ? actions[button.dataset.ledger] : undefined;
    if (!action) return;
    action();
    render();
  });

  say(CAPTION_IDLE);
  render();
}
